using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameKanbanColumn;

public record RenameKanbanColumnCommand(Guid CallerOrganizationId, Guid BoardId, Guid ColumnId, string Name) : IRequest<Result>;
