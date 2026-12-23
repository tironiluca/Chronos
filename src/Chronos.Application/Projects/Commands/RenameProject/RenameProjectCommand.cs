using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.RenameProject;

public record RenameProjectCommand(Guid CallerOrganizationId, Guid ProjectId, string Name, string Code) : IRequest<Result>;
