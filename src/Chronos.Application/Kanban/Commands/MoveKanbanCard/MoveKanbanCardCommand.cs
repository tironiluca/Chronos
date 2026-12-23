using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.MoveKanbanCard;

// ColumnId = where the card is now (route), TargetColumnId = where it goes, which can be the same one.
// Both on BoardId. BeforeCardId = the card of the target column it goes above; null = the bottom.
public record MoveKanbanCardCommand(Guid CallerOrganizationId, Guid BoardId, Guid ColumnId, Guid CardId, Guid TargetColumnId, Guid? BeforeCardId = null) : IRequest<Result>;
