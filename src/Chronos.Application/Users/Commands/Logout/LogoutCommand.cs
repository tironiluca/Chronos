using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.Logout;

public record LogoutCommand(string SessionToken) : IRequest<Result>;
