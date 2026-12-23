using Chronos.Domain.Projects;
using FluentAssertions;
using Xunit;

namespace Chronos.Domain.Tests.Projects;

public class ProjectTests
{
    [Fact]
    public void AddTask_WithValidDates_AddsTaskToProject()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));

        var task = project.AddTask("Install PLC", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 10));

        project.Tasks.Should().ContainSingle().Which.Should().BeSameAs(task);
    }

    [Fact]
    public void AddTask_WithEndDateBeforeStartDate_Throws()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));

        var act = () => project.AddTask("Install PLC", new DateOnly(2026, 1, 10), new DateOnly(2026, 1, 5));

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Activate_WhenPlanned_SetsStatusToActive()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));

        project.Activate();

        project.Status.Should().Be(ProjectStatus.Active);
    }

    [Fact]
    public void Activate_WhenAlreadyActive_Throws()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        project.Activate();

        var act = project.Activate;

        act.Should().Throw<InvalidOperationException>();
    }

    private static (Project Project, GanttTask A, GanttTask B, GanttTask C) ProjectWithThreeTasks()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        var a = project.AddTask("A", new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 6));
        var b = project.AddTask("B", new DateOnly(2026, 1, 7), new DateOnly(2026, 1, 8));
        var c = project.AddTask("C", new DateOnly(2026, 1, 9), new DateOnly(2026, 1, 10));
        return (project, a, b, c);
    }

    [Fact]
    public void AddTaskDependency_BetweenTasksOfTheProject_AddsEdgeToSuccessor()
    {
        var (project, a, b, _) = ProjectWithThreeTasks();

        var dependency = project.AddTaskDependency(b.Id, a.Id, DependencyType.FinishToStart, 2);

        b.Dependencies.Should().ContainSingle().Which.Should().BeSameAs(dependency);
        dependency.PredecessorTaskId.Should().Be(a.Id);
        dependency.LagDays.Should().Be(2);
        a.Dependencies.Should().BeEmpty();
    }

    [Fact]
    public void AddTaskDependency_WithPredecessorOutsideTheProject_Throws()
    {
        var (project, _, b, _) = ProjectWithThreeTasks();

        var act = () => project.AddTaskDependency(b.Id, Guid.NewGuid(), DependencyType.FinishToStart);

        act.Should().Throw<InvalidOperationException>().WithMessage("*Predecessor*not found*");
    }

    [Fact]
    public void AddTaskDependency_ForUnknownTask_Throws()
    {
        var (project, a, _, _) = ProjectWithThreeTasks();

        var act = () => project.AddTaskDependency(Guid.NewGuid(), a.Id, DependencyType.FinishToStart);

        act.Should().Throw<InvalidOperationException>().WithMessage("*not found*");
    }

    [Fact]
    public void AddTaskDependency_ClosingADirectCycle_Throws()
    {
        var (project, a, b, _) = ProjectWithThreeTasks();
        project.AddTaskDependency(b.Id, a.Id, DependencyType.FinishToStart);

        var act = () => project.AddTaskDependency(a.Id, b.Id, DependencyType.FinishToStart);

        act.Should().Throw<InvalidOperationException>().WithMessage("*cycle*");
        a.Dependencies.Should().BeEmpty();
    }

    [Fact]
    public void AddTaskDependency_ClosingATransitiveCycle_Throws()
    {
        var (project, a, b, c) = ProjectWithThreeTasks();
        project.AddTaskDependency(b.Id, a.Id, DependencyType.FinishToStart); // A -> B
        project.AddTaskDependency(c.Id, b.Id, DependencyType.FinishToStart); // B -> C

        var act = () => project.AddTaskDependency(a.Id, c.Id, DependencyType.FinishToStart); // C -> A

        act.Should().Throw<InvalidOperationException>().WithMessage("*cycle*");
    }

    [Fact]
    public void AddTaskDependency_DiamondWithoutCycle_IsAllowed()
    {
        var (project, a, b, c) = ProjectWithThreeTasks();
        project.AddTaskDependency(b.Id, a.Id, DependencyType.FinishToStart); // A -> B
        project.AddTaskDependency(c.Id, b.Id, DependencyType.FinishToStart); // B -> C

        var act = () => project.AddTaskDependency(c.Id, a.Id, DependencyType.FinishToStart); // A -> C

        act.Should().NotThrow();
        c.Dependencies.Should().HaveCount(2);
    }

    [Fact]
    public void AddTaskDependency_OnItself_Throws()
    {
        var (project, a, _, _) = ProjectWithThreeTasks();

        var act = () => project.AddTaskDependency(a.Id, a.Id, DependencyType.FinishToStart);

        act.Should().Throw<InvalidOperationException>().WithMessage("*itself*");
    }

    [Fact]
    public void RemoveTask_DropsTheDependenciesOnItAndKeepsTheOthers()
    {
        var (project, a, b, c) = ProjectWithThreeTasks();
        project.AddTaskDependency(b.Id, a.Id, DependencyType.FinishToStart); // A -> B
        project.AddTaskDependency(c.Id, a.Id, DependencyType.FinishToStart); // A -> C
        project.AddTaskDependency(c.Id, b.Id, DependencyType.FinishToStart); // B -> C

        project.RemoveTask(b.Id);

        project.Tasks.Should().BeEquivalentTo(new[] { a, c });
        c.Dependencies.Should().ContainSingle().Which.PredecessorTaskId.Should().Be(a.Id);
    }

    [Fact]
    public void RemoveTask_MovesItsSubtasksUpToItsOwnParent()
    {
        var project = new Project(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));
        var (start, end) = (new DateOnly(2026, 1, 5), new DateOnly(2026, 1, 9));
        var phase = project.AddTask("Phase", start, end);
        var group = project.AddTask("Group", start, end, phase.Id);
        var step = project.AddTask("Step", start, end, group.Id);

        project.RemoveTask(group.Id);
        step.ParentTaskId.Should().Be(phase.Id);

        project.RemoveTask(phase.Id);
        step.ParentTaskId.Should().BeNull();
    }

    [Fact]
    public void RemoveTask_NotInTheProject_Throws()
    {
        var (project, _, _, _) = ProjectWithThreeTasks();

        project.Invoking(p => p.RemoveTask(Guid.NewGuid())).Should().Throw<InvalidOperationException>().WithMessage("*Task*not found*");
        project.Tasks.Should().HaveCount(3);
    }

    private static Project NewProject() => new(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 5));

    [Fact]
    public void Rename_ChangesNameAndCode_AndRefusesEmptyOnes()
    {
        var project = NewProject();

        project.Rename("Line 4 Upgrade", "l4u");

        (project.Name, project.Code).Should().Be(("Line 4 Upgrade", "L4U"));
        project.Invoking(p => p.Rename(" ", "L5U")).Should().Throw<ArgumentException>();
        project.Invoking(p => p.Rename("Line 5 Upgrade", " ")).Should().Throw<ArgumentException>();
        (project.Name, project.Code).Should().Be(("Line 4 Upgrade", "L4U"));
    }

    [Fact]
    public void CompleteAndReopen_SetAndClearTheEndDate()
    {
        var project = NewProject();
        project.Activate();

        project.Complete(new DateOnly(2026, 3, 31));
        (project.Status, project.EndDate).Should().Be((ProjectStatus.Completed, new DateOnly(2026, 3, 31)));

        project.Reopen();
        (project.Status, project.EndDate).Should().Be((ProjectStatus.Active, null));
    }

    [Fact]
    public void Complete_BeforeItStarts_ThrowsAndLeavesItActive()
    {
        var project = NewProject();
        project.Activate();

        project.Invoking(p => p.Complete(new DateOnly(2026, 1, 4))).Should().Throw<InvalidOperationException>()
            .WithMessage("The project starts on 2026-01-05, so it cannot end on 2026-01-04.");
        project.Status.Should().Be(ProjectStatus.Active);

        project.Complete(project.StartDate);
        project.Status.Should().Be(ProjectStatus.Completed);
    }

    [Fact]
    public void CompleteAndReopen_FromTheWrongStatus_Throw()
    {
        var project = NewProject();

        project.Invoking(p => p.Complete(new DateOnly(2026, 3, 31))).Should().Throw<InvalidOperationException>().WithMessage("*Current status: Planned.");
        project.Invoking(p => p.Reopen()).Should().Throw<InvalidOperationException>().WithMessage("*Current status: Planned.");
    }
}
