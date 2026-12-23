using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameBoard;

public record RenameBoardCommand(Guid CallerOrganizationId, Guid BoardId, string Name) : IRequest<Result>;
