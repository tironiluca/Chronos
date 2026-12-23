using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.DeleteBoard;

public record DeleteBoardCommand(Guid CallerOrganizationId, Guid BoardId) : IRequest<Result>;
