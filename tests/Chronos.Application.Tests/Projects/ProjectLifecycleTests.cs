using Chronos.Application.Common;
using Chronos.Application.Kanban;
using Chronos.Application.Projects;
using Chronos.Application.Projects.Commands.ActivateProject;
using Chronos.Application.Projects.Commands.CancelProject;
using Chronos.Application.Projects.Commands.ChangeProjectStartDate;
using Chronos.Application.Projects.Commands.CompleteProject;
using Chronos.Application.Projects.Commands.DeleteProject;
using Chronos.Application.Projects.Commands.PutProjectOnHold;
using Chronos.Application.Projects.Commands.RenameProject;
using Chronos.Application.Projects.Commands.ReopenProject;
using Chronos.Domain.Kanban;
using Chronos.Domain.Projects;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Projects;

public class ProjectLifecycleTests
{
    private static readonly DateOnly End = new(2026, 3, 31);

    private readonly Guid _organizationId = Guid.NewGuid();
    private readonly IProjectRepository _projectRepository = Substitute.For<IProjectRepository>();
    private readonly IBoardRepository _boardRepository = Substitute.For<IBoardRepository>();
    private readonly Project _project;

    public ProjectLifecycleTests()
    {
        _project = new Project(_organizationId, "Lien 3", "L3U", new DateOnly(2026, 1, 5));
        _projectRepository.GetByIdAsync(_project.Id, Arg.Any<CancellationToken>()).Returns(_project);
        _projectRepository.GetByCodeAsync(_organizationId, "L3U", Arg.Any<CancellationToken>()).Returns(_project);
    }

    private Task<Result> Rename(Guid organizationId, string name, string code) =>
        new RenameProjectCommandHandler(_projectRepository).Handle(new RenameProjectCommand(organizationId, _project.Id, name, code), CancellationToken.None);

    private Task<Result> Activate(Guid organizationId) =>
        new ActivateProjectCommandHandler(_projectRepository).Handle(new ActivateProjectCommand(organizationId, _project.Id), CancellationToken.None);

    private Task<Result> Complete(Guid organizationId) =>
        new CompleteProjectCommandHandler(_projectRepository).Handle(new CompleteProjectCommand(organizationId, _project.Id, End), CancellationToken.None);

    private Task<Result> ChangeStart(Guid organizationId, DateOnly startDate) =>
        new ChangeProjectStartDateCommandHandler(_projectRepository).Handle(new ChangeProjectStartDateCommand(organizationId, _project.Id, startDate), CancellationToken.None);

    private Task<Result> Hold(Guid organizationId) =>
        new PutProjectOnHoldCommandHandler(_projectRepository).Handle(new PutProjectOnHoldCommand(organizationId, _project.Id), CancellationToken.None);

    private Task<Result> Cancel(Guid organizationId) =>
        new CancelProjectCommandHandler(_projectRepository).Handle(new CancelProjectCommand(organizationId, _project.Id), CancellationToken.None);

    private Task<Result> Reopen(Guid organizationId) =>
        new ReopenProjectCommandHandler(_projectRepository).Handle(new ReopenProjectCommand(organizationId, _project.Id), CancellationToken.None);

    private Task<Result> Delete(Guid organizationId) =>
        new DeleteProjectCommandHandler(_projectRepository, _boardRepository).Handle(new DeleteProjectCommand(organizationId, _project.Id), CancellationToken.None);

    [Fact]
    public async Task Rename_KeepingItsOwnCode_IsAllowed()
    {
        (await Rename(_organizationId, "Line 3", " l3u ")).IsSuccess.Should().BeTrue();

        (_project.Name, _project.Code).Should().Be(("Line 3", "L3U"));
        await _projectRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Rename_ToACodeOfAnotherProject_IsRefused()
    {
        var other = new Project(_organizationId, "Warehouse move", "WHM", new DateOnly(2026, 1, 5));
        _projectRepository.GetByCodeAsync(_organizationId, "WHM", Arg.Any<CancellationToken>()).Returns(other);

        (await Rename(_organizationId, "Line 3", "whm")).Error.Should().Be("Project code 'WHM' is already registered for this organization.");

        (_project.Name, _project.Code).Should().Be(("Lien 3", "L3U"));
        await _projectRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Status_GoesToActiveToCompletedAndBack_AndSaysWhyNotOtherwise()
    {
        (await Complete(_organizationId)).Error.Should().Be("Only an Active project can be completed. Current status: Planned.");
        (await Activate(_organizationId)).IsSuccess.Should().BeTrue();
        (await Activate(_organizationId)).Error.Should().Be("Only a Planned project can be activated. Current status: Active.");
        (await Reopen(_organizationId)).Error.Should().Be("Only an OnHold, Completed or Cancelled project can be reopened. Current status: Active.");
        (await Complete(_organizationId)).IsSuccess.Should().BeTrue();
        _project.EndDate.Should().Be(End);
        (await Reopen(_organizationId)).IsSuccess.Should().BeTrue();

        (_project.Status, _project.EndDate).Should().Be((ProjectStatus.Active, null));
        await _projectRepository.Received(3).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Delete_RemovesTheProject_AndItsBoardStandsAlone()
    {
        var task = _project.AddTask("Install PLC", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));
        var board = new Board(_organizationId, "Line 3 Kanban", _project.Id);
        var card = board.AddColumn("To Do", 0).AddCard("Order the PLC", task.Id);
        _boardRepository.GetByLinkedProjectAsync(_organizationId, _project.Id,
            Arg.Is<IReadOnlyCollection<Guid>>(ids => ids.Single() == task.Id), Arg.Any<CancellationToken>()).Returns(new[] { board });

        (await Delete(_organizationId)).IsSuccess.Should().BeTrue();

        _projectRepository.Received(1).Remove(_project);
        await _projectRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
        board.ProjectId.Should().BeNull();
        card.GanttTaskId.Should().BeNull();
    }

    [Fact]
    public async Task AnotherOrganizationsProject_IsNotFound()
    {
        var intruder = Guid.NewGuid();

        foreach (var result in new[] { await Rename(intruder, "Mine", "MINE"), await Activate(intruder), await Complete(intruder), await Reopen(intruder), await Hold(intruder), await Cancel(intruder), await ChangeStart(intruder, End), await Delete(intruder) })
            result.Error.Should().Be($"Project '{_project.Id}' was not found.");

        (_project.Name, _project.Status, _project.StartDate).Should().Be(("Lien 3", ProjectStatus.Planned, new DateOnly(2026, 1, 5)));
        _projectRepository.DidNotReceive().Remove(Arg.Any<Project>());
        await _projectRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task HoldAndCancel_CanBeUndone_AndSayWhyNotOtherwise()
    {
        (await Hold(_organizationId)).Error.Should().Be("Only an Active project can be put on hold. Current status: Planned.");
        await Activate(_organizationId);
        (await Hold(_organizationId)).IsSuccess.Should().BeTrue();
        _project.Status.Should().Be(ProjectStatus.OnHold);
        (await Reopen(_organizationId)).IsSuccess.Should().BeTrue();
        (await Cancel(_organizationId)).IsSuccess.Should().BeTrue();
        _project.Status.Should().Be(ProjectStatus.Cancelled);
        (await Cancel(_organizationId)).Error.Should().Be("Only a Planned, Active or OnHold project can be cancelled. Current status: Cancelled.");
        (await Reopen(_organizationId)).IsSuccess.Should().BeTrue();

        _project.Status.Should().Be(ProjectStatus.Active);
        await _projectRepository.Received(5).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task ChangeStartDate_IsSaved_UnlessTheProjectEndedBefore()
    {
        (await ChangeStart(_organizationId, new DateOnly(2026, 2, 1))).IsSuccess.Should().BeTrue();
        await Activate(_organizationId);
        await Complete(_organizationId);
        _projectRepository.ClearReceivedCalls();

        (await ChangeStart(_organizationId, End.AddDays(1))).Error.Should().Be("The project ended on 2026-03-31, so it cannot start on 2026-04-01.");

        _project.StartDate.Should().Be(new DateOnly(2026, 2, 1));
        await _projectRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
