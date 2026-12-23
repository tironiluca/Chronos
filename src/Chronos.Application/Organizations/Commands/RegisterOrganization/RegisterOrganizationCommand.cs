using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Organizations.Commands.RegisterOrganization;

public record RegisterOrganizationCommand(string Name, string Code, string Email, string DisplayName, string Password) : IRequest<Result<Guid>>;
