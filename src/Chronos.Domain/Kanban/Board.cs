using Chronos.Domain.Common;

namespace Chronos.Domain.Kanban;

// A Kanban board for tracking work. ProjectId is optional -- a department board doesn't need to
// be linked to a Gantt project (see docs/ARCHITECTURE.md's resource-availability section).
public class Board : AggregateRoot
{
    private readonly List<KanbanColumn> _columns = new();

    public Guid OrganizationId { get; private set; }
    public string Name { get; private set; } = default!;
    public Guid? ProjectId { get; private set; }

    public IReadOnlyCollection<KanbanColumn> Columns => _columns.AsReadOnly();

    private Board() { } // EF Core

    public Board(Guid organizationId, string name, Guid? projectId = null)
    {
        if (organizationId == Guid.Empty)
            throw new ArgumentException("Organization id is required.", nameof(organizationId));
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Board name is required.", nameof(name));

        OrganizationId = organizationId;
        Name = name;
        ProjectId = projectId;
    }

    public void Rename(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Board name is required.", nameof(name));

        Name = name;
    }

    public KanbanColumn AddColumn(string name, int order)
    {
        var column = new KanbanColumn(Id, name, order);
        _columns.Add(column);
        return column;
    }

    // Only an empty column: its cards would go with it, and whoever deletes a column may not have
    // looked at every card in it.
    public void RemoveColumn(Guid columnId)
    {
        var column = _columns.FirstOrDefault(c => c.Id == columnId)
            ?? throw new InvalidOperationException($"Column '{columnId}' was not found.");
        if (column.Cards.Count > 0)
            throw new InvalidOperationException($"Column '{column.Name}' still has cards. Move or delete them first.");

        _columns.Remove(column);
    }

    // The task was deleted: its cards stay, without the link.
    public void UnlinkTask(Guid ganttTaskId) => UnlinkTasks([ganttTaskId]);

    // The project was deleted with its tasks: the board stays, and stands alone. taskIds because a
    // card can point at a task without its board belonging to the task's project.
    public void UnlinkProject(Guid projectId, IReadOnlyCollection<Guid> taskIds)
    {
        if (ProjectId == projectId)
            ProjectId = null;
        UnlinkTasks(taskIds);
    }

    private void UnlinkTasks(IReadOnlyCollection<Guid> taskIds)
    {
        foreach (var card in _columns.SelectMany(c => c.Cards).Where(c => c.GanttTaskId is { } id && taskIds.Contains(id)))
            card.UnlinkTask();
    }

    // Moves a card to another column of this board, or to another place in its own: above
    // beforeCardId, or to the bottom when that is null. A card rather than a position, because a
    // position means another place once someone else has moved something.
    public KanbanCard MoveCard(Guid cardId, Guid fromColumnId, Guid toColumnId, Guid? beforeCardId = null)
    {
        var from = _columns.FirstOrDefault(c => c.Id == fromColumnId)
            ?? throw new InvalidOperationException($"Column '{fromColumnId}' was not found.");
        var card = from.Cards.FirstOrDefault(c => c.Id == cardId)
            ?? throw new InvalidOperationException($"Card '{cardId}' was not found.");
        var to = _columns.FirstOrDefault(c => c.Id == toColumnId)
            ?? throw new InvalidOperationException($"Column '{toColumnId}' was not found.");

        // Before anything changes, so that a refused move leaves the card where it was.
        if (beforeCardId is not null && (beforeCardId == cardId || to.Cards.All(c => c.Id != beforeCardId)))
            throw new InvalidOperationException($"Card '{beforeCardId}' was not found.");

        from.DetachCard(card);
        to.InsertCard(card, beforeCardId);
        return card;
    }
}
