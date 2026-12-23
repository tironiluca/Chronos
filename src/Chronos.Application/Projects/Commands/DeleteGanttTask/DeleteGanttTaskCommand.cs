using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.DeleteGanttTask;

public record DeleteGanttTaskCommand(Guid CallerOrganizationId, Guid ProjectId, Guid TaskId) : IRequest<Result>;
