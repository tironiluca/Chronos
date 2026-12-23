using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.DeleteKanbanColumn;

public record DeleteKanbanColumnCommand(Guid CallerOrganizationId, Guid BoardId, Guid ColumnId) : IRequest<Result>;
