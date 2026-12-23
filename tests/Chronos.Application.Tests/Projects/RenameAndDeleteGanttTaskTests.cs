using Chronos.Application.Common;
using Chronos.Application.Kanban;
using Chronos.Application.Projects;
using Chronos.Application.Projects.Commands.DeleteGanttTask;
using Chronos.Application.Projects.Commands.RenameGanttTask;
using Chronos.Domain.Kanban;
using Chronos.Domain.Projects;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Projects;

public class RenameAndDeleteGanttTaskTests
{
    private readonly Guid _organizationId = Guid.NewGuid();
    private readonly IProjectRepository _projectRepository = Substitute.For<IProjectRepository>();
    private readonly IBoardRepository _boardRepository = Substitute.For<IBoardRepository>();
    private readonly Project _project;
    private readonly GanttTask _task;

    public RenameAndDeleteGanttTaskTests()
    {
        _project = new Project(_organizationId, "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        _task = _project.AddTask("Instal PLC", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));
        _projectRepository.GetByIdAsync(_project.Id, Arg.Any<CancellationToken>()).Returns(_project);
        _boardRepository.GetByLinkedTaskAsync(Arg.Any<Guid>(), Arg.Any<Guid>(), Arg.Any<CancellationToken>()).Returns(Array.Empty<Board>());
    }

    private Task<Result> Rename(Guid organizationId, Guid taskId) =>
        new RenameGanttTaskCommandHandler(_projectRepository)
            .Handle(new RenameGanttTaskCommand(organizationId, _project.Id, taskId, "Install PLC"), CancellationToken.None);

    private Task<Result> Delete(Guid organizationId, Guid taskId) =>
        new DeleteGanttTaskCommandHandler(_projectRepository, _boardRepository)
            .Handle(new DeleteGanttTaskCommand(organizationId, _project.Id, taskId), CancellationToken.None);

    [Fact]
    public async Task Rename_ChangesTheNameAndSaves()
    {
        (await Rename(_organizationId, _task.Id)).IsSuccess.Should().BeTrue();

        _task.Name.Should().Be("Install PLC");
        await _projectRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Delete_RemovesTheTask_AndItsCardsStayWithoutTheLink()
    {
        var board = new Board(_organizationId, "Line 3 Kanban", _project.Id);
        var card = board.AddColumn("To Do", 0).AddCard("Order the PLC", _task.Id);
        _boardRepository.GetByLinkedTaskAsync(_organizationId, _task.Id, Arg.Any<CancellationToken>()).Returns(new[] { board });

        (await Delete(_organizationId, _task.Id)).IsSuccess.Should().BeTrue();

        _project.Tasks.Should().BeEmpty();
        board.Columns.Single().Cards.Should().ContainSingle().Which.Should().BeSameAs(card);
        card.GanttTaskId.Should().BeNull();
        await _projectRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task AnotherOrganizationsProject_IsNotFound_AndAnUnknownTaskToo()
    {
        var (intruder, missing) = (Guid.NewGuid(), Guid.NewGuid());

        (await Rename(intruder, _task.Id)).Error.Should().Be($"Project '{_project.Id}' was not found.");
        (await Delete(intruder, _task.Id)).Error.Should().Be($"Project '{_project.Id}' was not found.");
        (await Rename(_organizationId, missing)).Error.Should().Be($"Task '{missing}' was not found.");
        (await Delete(_organizationId, missing)).Error.Should().Be($"Task '{missing}' was not found.");

        _project.Tasks.Should().ContainSingle().Which.Name.Should().Be("Instal PLC");
        await _projectRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
