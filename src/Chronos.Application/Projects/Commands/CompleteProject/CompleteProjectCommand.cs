using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.CompleteProject;

public record CompleteProjectCommand(Guid CallerOrganizationId, Guid ProjectId, DateOnly EndDate) : IRequest<Result>;
