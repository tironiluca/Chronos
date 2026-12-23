using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameKanbanCard;

public record RenameKanbanCardCommand(Guid CallerOrganizationId, Guid BoardId, Guid ColumnId, Guid CardId, string Title) : IRequest<Result>;
