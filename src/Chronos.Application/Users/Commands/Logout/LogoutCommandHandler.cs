using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.Logout;

public class LogoutCommandHandler : IRequestHandler<LogoutCommand, Result>
{
    private readonly IUserSessionRepository _sessionRepository;

    public LogoutCommandHandler(IUserSessionRepository sessionRepository)
    {
        _sessionRepository = sessionRepository;
    }

    // Always succeeds: a session that is already gone is what the caller wants.
    public async Task<Result> Handle(LogoutCommand request, CancellationToken cancellationToken)
    {
        await _sessionRepository.DeleteAsync(SecretToken.Hash(request.SessionToken), cancellationToken);
        return Result.Success();
    }
}
