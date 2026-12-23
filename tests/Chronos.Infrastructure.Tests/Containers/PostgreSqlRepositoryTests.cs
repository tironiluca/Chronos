using Chronos.Domain.Kanban;
using Chronos.Domain.Leave;
using Chronos.Domain.Projects;
using Chronos.Domain.Users;
using Chronos.Infrastructure.Persistence;
using Chronos.Infrastructure.Persistence.Repositories;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Chronos.Infrastructure.Tests.Containers;

// Same round trips as SqlServerRepositoryTests, run against a real PostgreSQL container --
// the point is proving the abstraction holds across providers, not proving each provider's
// SQL dialect works in isolation, so keeping the two test classes near-identical is deliberate.
[Trait("Category", "Container")]
public class PostgreSqlRepositoryTests : IClassFixture<PostgreSqlContainerFixture>, IAsyncLifetime
{
    private readonly PostgreSqlContainerFixture _fixture;
    private ChronosDbContext _context = default!;

    public PostgreSqlRepositoryTests(PostgreSqlContainerFixture fixture)
    {
        _fixture = fixture;
    }

    public async Task InitializeAsync()
    {
        var options = new DbContextOptionsBuilder<PostgreSqlChronosDbContext>()
            .UseNpgsql(_fixture.ConnectionString)
            .Options;

        _context = new PostgreSqlChronosDbContext(options);
        await _context.Database.MigrateAsync();
    }

    public Task DisposeAsync()
    {
        _context.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task ProjectRepository_AddAsync_ThenGetById_RoundTripsWithTasks_OnPostgreSql()
    {
        var repository = new ProjectRepository(_context);
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        project.AddTask("Install PLC", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));

        await repository.AddAsync(project);
        await repository.SaveChangesAsync();

        var reloaded = await repository.GetByIdAsync(project.Id);
        reloaded.Should().NotBeNull();
        reloaded!.Tasks.Should().ContainSingle(t => t.Name == "Install PLC");
    }

    [Fact]
    public async Task LeaveRequestRepository_AddAsync_ThenGetById_RoundTrips_OnPostgreSql()
    {
        var repository = new LeaveRequestRepository(_context);
        var leaveRequest = new LeaveRequest(Guid.NewGuid(), Guid.NewGuid(), LeaveType.Vacation,
            new DateOnly(2026, 8, 10), new DateOnly(2026, 8, 17));

        await repository.AddAsync(leaveRequest);
        await repository.SaveChangesAsync();

        var reloaded = await repository.GetByIdAsync(leaveRequest.Id);
        reloaded.Should().NotBeNull();
        reloaded!.Status.Should().Be(LeaveStatus.Pending);
    }

    [Fact]
    public async Task UserRepository_GetByEmailAsync_IsCaseInsensitive_OnPostgreSql()
    {
        var repository = new UserRepository(_context);
        await repository.AddAsync(new User(Guid.NewGuid(), "Luca@Example.com", "Luca", "hash"));
        await repository.SaveChangesAsync();

        var found = await repository.GetByEmailAsync("luca@example.com");

        found.Should().NotBeNull();
    }

    [Fact]
    public async Task InvitationRepository_ReplacingAnInvitation_InOneSave_KeepsOnlyTheNewOne_OnPostgreSql()
    {
        var repository = new InvitationRepository(_context);
        var organizationId = Guid.NewGuid();
        var expiresAtUtc = new DateTime(2026, 1, 8, 12, 0, 0, DateTimeKind.Utc);
        var first = new Invitation(organizationId, "bea@example.com", UserRole.Employee, $"first-{organizationId:N}", expiresAtUtc);
        await repository.AddAsync(first);
        await repository.SaveChangesAsync();

        repository.Remove(first);
        await repository.AddAsync(new Invitation(organizationId, "bea@example.com", UserRole.Approver, $"second-{organizationId:N}", expiresAtUtc));
        await repository.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        var open = await repository.GetByOrganizationAsync(organizationId);
        open.Should().ContainSingle(i => i.Role == UserRole.Approver).Which.ExpiresAtUtc.Should().Be(expiresAtUtc).And.BeIn(DateTimeKind.Utc);
    }

    // Supabase would otherwise serve the table to anyone with the project's anon key.
    [Theory]
    [InlineData("Invitations")]
    [InlineData("UserSessions")]
    public async Task Table_HasRowLevelSecurity_AfterMigrating(string table)
    {
        var enabled = await _context.Database
            .SqlQuery<bool>($"""SELECT relrowsecurity AS "Value" FROM pg_class WHERE relname = {table}""")
            .SingleAsync();

        enabled.Should().BeTrue();
    }

    [Fact]
    public async Task UserSessionRepository_DeletesByTokenAndByExpiry_AndMissingOnesAreFine_OnPostgreSql()
    {
        var repository = new UserSessionRepository(_context);
        var userId = Guid.NewGuid();
        var now = new DateTime(2026, 1, 8, 12, 0, 0, DateTimeKind.Utc);
        await repository.AddAsync(new UserSession(userId, $"old-{userId:N}", now - UserSession.Lifetime));
        await repository.AddAsync(new UserSession(userId, $"current-{userId:N}", now));
        await repository.AddAsync(new UserSession(userId, $"left-{userId:N}", now));
        await repository.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        await repository.DeleteExpiredAsync(now);
        await repository.DeleteAsync($"left-{userId:N}");
        await repository.DeleteAsync($"left-{userId:N}");

        var remaining = await repository.GetByUserAsync(userId);
        remaining.Should().ContainSingle(s => s.TokenHash == $"current-{userId:N}")
            .Which.ExpiresAtUtc.Should().Be(now + UserSession.Lifetime).And.BeIn(DateTimeKind.Utc);
    }

    // More ids than SQL Server takes parameters (2100).
    [Fact]
    public async Task UserRepository_GetByIds_TakesThousandsOfIds_OnPostgreSql()
    {
        var repository = new UserRepository(_context);
        var user = new User(Guid.NewGuid(), $"{Guid.NewGuid():N}@example.com", "Ada", "hash");
        await repository.AddAsync(user);
        await repository.SaveChangesAsync();

        var found = await repository.GetByIdsAsync(Enumerable.Range(0, 2500).Select(_ => Guid.NewGuid()).Append(user.Id).ToList());

        found.Should().ContainSingle().Which.Id.Should().Be(user.Id);
        found[0].IsGroupAdmin.Should().BeFalse();
    }

    [Fact]
    public async Task LeaveRequestRepository_GetPendingOrApproved_KeepsWhatOverlapsThePeriod_OnPostgreSql()
    {
        var repository = new LeaveRequestRepository(_context);
        var organizationId = Guid.NewGuid();
        LeaveRequest Leave(DateOnly start, DateOnly end) => new(organizationId, Guid.NewGuid(), LeaveType.Vacation, start, end);
        var intoIt = Leave(new DateOnly(2031, 4, 20), new DateOnly(2031, 5, 1));
        var approved = Leave(new DateOnly(2031, 5, 31), new DateOnly(2031, 6, 9));
        var rejected = Leave(new DateOnly(2031, 5, 5), new DateOnly(2031, 5, 6));
        var cancelled = Leave(new DateOnly(2031, 5, 5), new DateOnly(2031, 5, 6));
        approved.Approve(Guid.NewGuid());
        rejected.Reject(Guid.NewGuid(), "Too many away.");
        cancelled.Cancel();
        foreach (var request in new[]
        {
            intoIt, approved, rejected, cancelled,
            Leave(new DateOnly(2031, 4, 1), new DateOnly(2031, 4, 30)), Leave(new DateOnly(2031, 6, 1), new DateOnly(2031, 6, 2))
        })
            await repository.AddAsync(request);
        await repository.SaveChangesAsync();

        var found = await repository.GetPendingOrApprovedAsync(new DateOnly(2031, 5, 1), new DateOnly(2031, 5, 31));

        found.Select(l => l.Id).Should().BeEquivalentTo(new[] { intoIt.Id, approved.Id });
    }

    // The rows go, not only the objects: read back through the tables, since a deleted parent hides
    // what was left behind.
    [Fact]
    public async Task DeletingTasksCardsColumnsAndBoards_LeavesNoRowsBehind_OnPostgreSql()
    {
        var (projects, boards) = (new ProjectRepository(_context), new BoardRepository(_context));
        var organizationId = Guid.NewGuid();
        var project = new Project(organizationId, "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        var design = project.AddTask("Design", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));
        var build = project.AddTask("Build", new DateOnly(2026, 1, 12), new DateOnly(2026, 1, 20));
        var handover = project.AddTask("Handover", new DateOnly(2026, 1, 21), new DateOnly(2026, 1, 22));
        project.AddTaskDependency(build.Id, design.Id, DependencyType.FinishToStart);
        project.AddTaskDependency(handover.Id, build.Id, DependencyType.FinishToStart);
        await projects.AddAsync(project);
        var board = new Board(organizationId, "Line 3 Kanban", project.Id);
        var todo = board.AddColumn("To Do", 0);
        var empty = board.AddColumn("Blocked", 1);
        var linked = todo.AddCard("Order parts", build.Id);
        var dropped = todo.AddCard("Added twice");
        await boards.AddAsync(board);
        await boards.AddAsync(new Board(organizationId, "Unlinked"));
        await boards.SaveChangesAsync();
        _context.ChangeTracker.Clear();
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "GanttTaskDependencies" WHERE "GanttTaskId" = {build.Id}""")).Should().Be(1);
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "KanbanCards" WHERE "ColumnId" = {todo.Id}""")).Should().Be(2);

        (await projects.GetByIdAsync(project.Id))!.RemoveTask(build.Id);
        (await boards.GetByLinkedTaskAsync(Guid.NewGuid(), build.Id)).Should().BeEmpty();
        var reloaded = (await boards.GetByLinkedTaskAsync(organizationId, build.Id)).Should().ContainSingle().Subject;
        reloaded.UnlinkTask(build.Id);
        reloaded.RemoveColumn(empty.Id);
        reloaded.Columns.Single().RemoveCard(dropped.Id);
        await projects.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        var tasks = (await projects.GetByIdAsync(project.Id))!.Tasks;
        tasks.Select(t => t.Name).Should().BeEquivalentTo("Design", "Handover");
        tasks.SelectMany(t => t.Dependencies).Should().BeEmpty();
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "GanttTaskDependencies" WHERE "GanttTaskId" = {build.Id}""")).Should().Be(0);
        var kept = (await boards.GetByIdAsync(board.Id))!;
        kept.Columns.Should().ContainSingle().Which.Cards.Should().ContainSingle(c => c.Id == linked.Id && c.GanttTaskId == null);

        boards.Remove(kept);
        await boards.SaveChangesAsync();

        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "Boards" WHERE "Id" = {board.Id}""")).Should().Be(0);
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "KanbanColumns" WHERE "BoardId" = {board.Id}""")).Should().Be(0);
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "KanbanCards" WHERE "ColumnId" = {todo.Id}""")).Should().Be(0);
    }

    private Task<int> CountAsync(FormattableString sql) => _context.Database.SqlQuery<int>(sql).SingleAsync();

    [Fact]
    public async Task DeletingAProject_TakesItsTasks_AndUnlinksEveryBoardThatRefersToIt_OnPostgreSql()
    {
        var (projects, boards) = (new ProjectRepository(_context), new BoardRepository(_context));
        var organizationId = Guid.NewGuid();
        var project = new Project(organizationId, "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        var design = project.AddTask("Design", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));
        var build = project.AddTask("Build", new DateOnly(2026, 1, 12), new DateOnly(2026, 1, 20));
        project.AddTaskDependency(build.Id, design.Id, DependencyType.FinishToStart);
        await projects.AddAsync(project);
        var own = new Board(organizationId, "Line 3 Kanban", project.Id);
        var byCardOnly = new Board(organizationId, "Operations");
        var linkedCard = byCardOnly.AddColumn("To Do", 0).AddCard("Order parts", build.Id);
        foreach (var board in new[] { own, byCardOnly, new Board(organizationId, "Unrelated"), new Board(Guid.NewGuid(), "Elsewhere", project.Id) })
            await boards.AddAsync(board);
        await boards.SaveChangesAsync();
        _context.ChangeTracker.Clear();
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "GanttTasks" WHERE "ProjectId" = {project.Id}""")).Should().Be(2);

        var reloaded = (await projects.GetByIdAsync(project.Id))!;
        var taskIds = reloaded.Tasks.Select(t => t.Id).ToList();
        var linked = await boards.GetByLinkedProjectAsync(organizationId, project.Id, taskIds);
        linked.Select(b => b.Id).Should().BeEquivalentTo(new[] { own.Id, byCardOnly.Id });
        (await boards.GetByLinkedProjectAsync(organizationId, project.Id, Array.Empty<Guid>())).Select(b => b.Id).Should().Equal(own.Id);
        foreach (var board in linked)
            board.UnlinkProject(project.Id, taskIds);
        projects.Remove(reloaded);
        await projects.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        (await projects.GetByIdAsync(project.Id)).Should().BeNull();
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "GanttTasks" WHERE "ProjectId" = {project.Id}""")).Should().Be(0);
        (await CountAsync($"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "GanttTaskDependencies" WHERE "GanttTaskId" = {build.Id}""")).Should().Be(0);
        (await boards.GetByIdAsync(own.Id))!.ProjectId.Should().BeNull();
        (await boards.GetByIdAsync(byCardOnly.Id))!.Columns.Single().Cards.Should().ContainSingle(c => c.Id == linkedCard.Id && c.GanttTaskId == null);
    }

    [Fact]
    public async Task CardOrder_SurvivesAReload_AlsoForCardsFromBeforeThereWasOne_OnPostgreSql()
    {
        var repository = new BoardRepository(_context);
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var (todo, done) = (board.AddColumn("To Do", 0), board.AddColumn("Done", 1));
        var cards = Enumerable.Range(0, 8).Select(i => todo.AddCard($"Card {i}")).ToList();
        var shipped = done.AddCard("Shipped");
        await repository.AddAsync(board);
        await repository.SaveChangesAsync();
        async Task<Board> ReloadAsync()
        {
            _context.ChangeTracker.Clear();
            return (await repository.GetByIdAsync(board.Id))!;
        }
        static IEnumerable<Guid> Ids(Board from, KanbanColumn column) => from.Columns.Single(c => c.Id == column.Id).CardsInOrder().Select(c => c.Id);

        Ids(await ReloadAsync(), todo).Should().Equal(cards.Select(c => c.Id));

        var reloaded = await ReloadAsync();
        reloaded.MoveCard(cards[7].Id, todo.Id, todo.Id, cards[0].Id);
        reloaded.MoveCard(cards[3].Id, todo.Id, done.Id, shipped.Id);
        await repository.SaveChangesAsync();
        reloaded = await ReloadAsync();
        Ids(reloaded, todo).Should().Equal(new[] { 7, 0, 1, 2, 4, 5, 6 }.Select(i => cards[i].Id));
        Ids(reloaded, done).Should().Equal(cards[3].Id, shipped.Id);

        // What the migration leaves behind on an existing board: every card at 0.
        await _context.Database.ExecuteSqlAsync($"""UPDATE "KanbanCards" SET "Order" = 0""");
        reloaded = await ReloadAsync();
        var before = Ids(reloaded, todo).ToList();
        Ids(await ReloadAsync(), todo).Should().Equal(before);
        reloaded = await ReloadAsync();
        reloaded.MoveCard(before[^1], todo.Id, todo.Id, before[1]);
        await repository.SaveChangesAsync();
        Ids(await ReloadAsync(), todo).Should().Equal(before.Take(1).Append(before[^1]).Concat(before.Skip(1).SkipLast(1)));
    }
}
