using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.CancelProject;

public record CancelProjectCommand(Guid CallerOrganizationId, Guid ProjectId) : IRequest<Result>;
