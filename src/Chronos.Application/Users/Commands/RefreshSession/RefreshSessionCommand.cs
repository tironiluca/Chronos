using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.RefreshSession;

public record RefreshSessionCommand(string SessionToken) : IRequest<Result<SessionDto>>;
