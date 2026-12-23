using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.ActivateProject;

public record ActivateProjectCommand(Guid CallerOrganizationId, Guid ProjectId) : IRequest<Result>;
