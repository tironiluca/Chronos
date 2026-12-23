using Chronos.Domain.Kanban;

namespace Chronos.Application.Kanban;

public interface IBoardRepository
{
    Task<Board?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Board>> GetByOrganizationAsync(Guid organizationId, CancellationToken cancellationToken = default);

    // Same as GetByOrganizationAsync but eager-loads each Board's Columns/Cards -- used by the
    // resource-availability query (see docs/ARCHITECTURE.md), which needs every card across every
    // board in the organization, not just one board's.
    Task<IReadOnlyList<Board>> GetDetailedByOrganizationAsync(Guid organizationId, CancellationToken cancellationToken = default);

    // The organization's boards with a card that points at this task, with their columns and cards.
    Task<IReadOnlyList<Board>> GetByLinkedTaskAsync(Guid organizationId, Guid ganttTaskId, CancellationToken cancellationToken = default);

    // The organization's boards that belong to this project or have a card that points at one of its tasks.
    Task<IReadOnlyList<Board>> GetByLinkedProjectAsync(Guid organizationId, Guid projectId, IReadOnlyCollection<Guid> taskIds, CancellationToken cancellationToken = default);

    Task AddAsync(Board board, CancellationToken cancellationToken = default);

    // Call after adding a column to an already-persisted Board's Columns collection -- see
    // IProjectRepository.TrackNewTask for why this is necessary.
    void TrackNewColumn(KanbanColumn column);

    // Call after adding a card to an already-persisted KanbanColumn's Cards collection -- same
    // reasoning as TrackNewColumn, one level deeper.
    void TrackNewCard(KanbanCard card);

    // Takes the board's columns and cards with it.
    void Remove(Board board);

    Task SaveChangesAsync(CancellationToken cancellationToken = default);
}
