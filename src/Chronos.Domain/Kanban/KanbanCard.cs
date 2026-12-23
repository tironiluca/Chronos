using Chronos.Domain.Common;

namespace Chronos.Domain.Kanban;

public class KanbanCard : Entity
{
    public Guid ColumnId { get; private set; }
    public string Title { get; private set; } = default!;

    // Lowest on top. Only compared with the other cards of the column (KanbanColumn.CardsInOrder).
    public int Order { get; private set; }

    // Nullable: a card isn't required to have an assignee. Set via AssignUser, not the
    // constructor -- same treatment as GanttTask.AssignedUserId.
    public Guid? AssignedUserId { get; private set; }

    // Optional link back to a GanttTask -- lets a card mirror a Gantt-tracked task without
    // duplicating its schedule data. Plain scalar, not an EF relationship, matching this
    // codebase's convention of referencing other aggregates by id only (e.g. GanttTask.ParentTaskId).
    public Guid? GanttTaskId { get; private set; }

    private KanbanCard() { } // EF Core

    public KanbanCard(Guid columnId, string title, int order, Guid? ganttTaskId = null)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Card title is required.", nameof(title));

        ColumnId = columnId;
        Title = title;
        Order = order;
        GanttTaskId = ganttTaskId;
    }

    public void Rename(string title)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Card title is required.", nameof(title));

        Title = title;
    }

    // Only via Board.UnlinkTask/UnlinkProject, when the task is deleted.
    internal void UnlinkTask() => GanttTaskId = null;

    // Only via Board.MoveCard (through KanbanColumn.InsertCard), so the card and the column
    // collections can't disagree about where the card lives.
    internal void PlaceIn(Guid columnId, int order)
    {
        ColumnId = columnId;
        Order = order;
    }

    // null unassigns the card.
    public void AssignUser(Guid? userId)
    {
        AssignedUserId = userId;
    }
}
