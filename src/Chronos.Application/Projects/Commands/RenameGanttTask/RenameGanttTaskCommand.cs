using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.RenameGanttTask;

public record RenameGanttTaskCommand(Guid CallerOrganizationId, Guid ProjectId, Guid TaskId, string Name) : IRequest<Result>;
