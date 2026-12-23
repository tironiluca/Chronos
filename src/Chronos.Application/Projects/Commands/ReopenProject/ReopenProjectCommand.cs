using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.ReopenProject;

public record ReopenProjectCommand(Guid CallerOrganizationId, Guid ProjectId) : IRequest<Result>;
