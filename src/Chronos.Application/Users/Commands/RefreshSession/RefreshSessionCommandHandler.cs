using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.RefreshSession;

public class RefreshSessionCommandHandler : IRequestHandler<RefreshSessionCommand, Result<SessionDto>>
{
    private readonly IUserSessionRepository _sessionRepository;
    private readonly IUserRepository _userRepository;
    private readonly IJwtTokenGenerator _jwtTokenGenerator;

    public RefreshSessionCommandHandler(
        IUserSessionRepository sessionRepository, IUserRepository userRepository, IJwtTokenGenerator jwtTokenGenerator)
    {
        _sessionRepository = sessionRepository;
        _userRepository = userRepository;
        _jwtTokenGenerator = jwtTokenGenerator;
    }

    // The session keeps its token. Replacing it on every use would sign people out whenever two tabs
    // renew at the same moment, and the cookie it lives in is already out of a script's reach.
    public async Task<Result<SessionDto>> Handle(RefreshSessionCommand request, CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var session = await _sessionRepository.GetByTokenHashAsync(SecretToken.Hash(request.SessionToken), cancellationToken);
        if (session is null || session.IsExpired(now))
            return Result.Failure<SessionDto>("The session has ended.");

        // Read again rather than copied from the old token, so a changed role takes effect here.
        var user = await _userRepository.GetByIdAsync(session.UserId, cancellationToken);
        if (user is null)
            return Result.Failure<SessionDto>("The session has ended.");

        session.Extend(now);
        await _sessionRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(new SessionDto(
            LoginResultDto.For(user, _jwtTokenGenerator.Generate(user)), request.SessionToken, session.ExpiresAtUtc));
    }
}
