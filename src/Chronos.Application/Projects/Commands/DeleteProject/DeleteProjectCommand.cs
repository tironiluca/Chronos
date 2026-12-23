using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.DeleteProject;

public record DeleteProjectCommand(Guid CallerOrganizationId, Guid ProjectId) : IRequest<Result>;
