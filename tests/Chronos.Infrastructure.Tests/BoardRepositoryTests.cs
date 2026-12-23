using Chronos.Domain.Kanban;
using Chronos.Domain.Projects;
using Chronos.Infrastructure.Persistence;
using Chronos.Infrastructure.Persistence.Repositories;
using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Chronos.Infrastructure.Tests;

// Fast, provider-agnostic tests run against Sqlite in-memory on every build -- see
// ProjectRepositoryTests for the same treatment on the Project/GanttTask aggregate.
public class BoardRepositoryTests : IDisposable
{
    private readonly SqliteConnection _connection;
    private readonly ChronosDbContext _context;

    public BoardRepositoryTests()
    {
        _connection = new SqliteConnection("Data Source=:memory:");
        _connection.Open();

        var options = new DbContextOptionsBuilder<ChronosDbContext>()
            .UseSqlite(_connection)
            .Options;

        _context = new ChronosDbContext(options);
        _context.Database.EnsureCreated();
    }

    [Fact]
    public async Task AddAsync_ThenSaveChanges_PersistsBoardWithColumnsAndCards()
    {
        var repository = new BoardRepository(_context);
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var column = board.AddColumn("To Do", 0);
        column.AddCard("Install PLC");

        await repository.AddAsync(board);
        await repository.SaveChangesAsync();

        var reloaded = await repository.GetByIdAsync(board.Id);
        reloaded.Should().NotBeNull();
        reloaded!.Columns.Should().ContainSingle(c => c.Name == "To Do")
            .Which.Cards.Should().ContainSingle(c => c.Title == "Install PLC");
    }

    // Regression test: adding a column to a Board reloaded from the DB (rather than one just
    // constructed) hits the same EF owned-collection Added/Modified heuristic bug as
    // ProjectRepositoryTests.AddTask_ToReloadedProject_ThenSaveChanges_Persists -- see
    // BoardRepository.TrackNewColumn.
    [Fact]
    public async Task AddColumn_ToReloadedBoard_ThenSaveChanges_Persists()
    {
        var repository = new BoardRepository(_context);
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        await repository.AddAsync(board);
        await repository.SaveChangesAsync();

        var reloaded = await repository.GetByIdAsync(board.Id);
        var column = reloaded!.AddColumn("To Do", 0);
        repository.TrackNewColumn(column);

        await repository.SaveChangesAsync();

        var reloadedAgain = await repository.GetByIdAsync(board.Id);
        reloadedAgain!.Columns.Should().ContainSingle(c => c.Name == "To Do");
    }

    // Same class of bug, one level deeper: a card added to a column that's already part of an
    // already-persisted (reloaded) board -- see BoardRepository.TrackNewCard.
    [Fact]
    public async Task AddCard_ToColumnOfReloadedBoard_ThenSaveChanges_Persists()
    {
        var repository = new BoardRepository(_context);
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        board.AddColumn("To Do", 0);
        await repository.AddAsync(board);
        await repository.SaveChangesAsync();

        var reloaded = await repository.GetByIdAsync(board.Id);
        var column = reloaded!.Columns.Single();
        var card = column.AddCard("Install PLC");
        repository.TrackNewCard(card);

        await repository.SaveChangesAsync();

        var reloadedAgain = await repository.GetByIdAsync(board.Id);
        reloadedAgain!.Columns.Single().Cards.Should().ContainSingle(c => c.Title == "Install PLC");
    }

    // Moving a card re-parents an owned entity (KanbanCard is OwnsMany'd under KanbanColumn).
    // Asserted through a fresh DbContext: the test's own context would hand back the same tracked
    // instances (identity resolution) and mask a write that never reached the database.
    [Fact]
    public async Task MoveCard_OnReloadedBoard_ThenSaveChanges_PersistsNewColumnAndKeepsCardIdentity()
    {
        var repository = new BoardRepository(_context);
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var done = board.AddColumn("Done", 1);
        var card = todo.AddCard("Install PLC");
        card.AssignUser(Guid.NewGuid());
        await repository.AddAsync(board);
        await repository.SaveChangesAsync();

        using (var moveContext = NewContext())
        {
            var moveRepository = new BoardRepository(moveContext);
            var reloaded = await moveRepository.GetByIdAsync(board.Id);
            reloaded!.MoveCard(card.Id, todo.Id, done.Id);
            await moveRepository.SaveChangesAsync();
        }

        using var verifyContext = NewContext();
        var persisted = await new BoardRepository(verifyContext).GetByIdAsync(board.Id);
        persisted!.Columns.Single(c => c.Id == todo.Id).Cards.Should().BeEmpty();
        var moved = persisted.Columns.Single(c => c.Id == done.Id).Cards.Should().ContainSingle().Subject;
        moved.Id.Should().Be(card.Id);
        moved.ColumnId.Should().Be(done.Id);
        moved.AssignedUserId.Should().Be(card.AssignedUserId);
    }

    private ChronosDbContext NewContext() =>
        new(new DbContextOptionsBuilder<ChronosDbContext>().UseSqlite(_connection).Options);

    // Regression coverage for the resource-availability query (see docs/ARCHITECTURE.md), which
    // needs every board's columns/cards loaded across a whole organization in one call.
    [Fact]
    public async Task GetDetailedByOrganizationAsync_EagerLoadsColumnsAndCardsAcrossAllBoardsInTheOrganization()
    {
        var organizationId = Guid.NewGuid();
        var repository = new BoardRepository(_context);
        var board = new Board(organizationId, "Line 3 Kanban");
        board.AddColumn("To Do", 0).AddCard("Install PLC");
        await repository.AddAsync(board);
        await repository.AddAsync(new Board(Guid.NewGuid(), "Other Org Board"));
        await repository.SaveChangesAsync();

        var found = await repository.GetDetailedByOrganizationAsync(organizationId);

        found.Should().ContainSingle(b => b.Id == board.Id)
            .Which.Columns.Should().ContainSingle(c => c.Name == "To Do")
            .Which.Cards.Should().ContainSingle(c => c.Title == "Install PLC");
    }

    public void Dispose()
    {
        _context.Dispose();
        _connection.Dispose();
    }

    // The rows go, not only the objects: read back through the tables, since a deleted parent hides
    // what was left behind.
    [Fact]
    public async Task DeletingTasksCardsColumnsAndBoards_LeavesNoRowsBehind()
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
    public async Task DeletingAProject_TakesItsTasks_AndUnlinksEveryBoardThatRefersToIt()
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
    public async Task CardOrder_SurvivesAReload_AlsoForCardsFromBeforeThereWasOne()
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
