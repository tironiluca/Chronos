using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.DeleteKanbanCard;

public record DeleteKanbanCardCommand(Guid CallerOrganizationId, Guid BoardId, Guid ColumnId, Guid CardId) : IRequest<Result>;
