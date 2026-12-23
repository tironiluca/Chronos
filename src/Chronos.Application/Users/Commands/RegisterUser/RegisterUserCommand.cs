using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.RegisterUser;

public record RegisterUserCommand(string InvitationToken, string DisplayName, string Password) : IRequest<Result<Guid>>;
