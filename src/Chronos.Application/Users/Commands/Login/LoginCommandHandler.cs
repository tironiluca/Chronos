using Chronos.Application.Common;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Users.Commands.Login;

public class LoginCommandHandler : IRequestHandler<LoginCommand, Result<SessionDto>>
{
    private readonly IUserRepository _userRepository;
    private readonly IUserSessionRepository _sessionRepository;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenGenerator _jwtTokenGenerator;

    public LoginCommandHandler(
        IUserRepository userRepository,
        IUserSessionRepository sessionRepository,
        IPasswordHasher passwordHasher,
        IJwtTokenGenerator jwtTokenGenerator)
    {
        _userRepository = userRepository;
        _sessionRepository = sessionRepository;
        _passwordHasher = passwordHasher;
        _jwtTokenGenerator = jwtTokenGenerator;
    }

    public async Task<Result<SessionDto>> Handle(LoginCommand request, CancellationToken cancellationToken)
    {
        var user = await _userRepository.GetByEmailAsync(request.Email, cancellationToken);

        // Deliberately the same error for "no such user" and "wrong password" -- do not let a
        // caller enumerate which emails are registered.
        if (user is null || !_passwordHasher.Verify(user.PasswordHash, request.Password))
            return Result.Failure<SessionDto>("Invalid email or password.");

        // Nothing else cleans up after browsers that never came back.
        var now = DateTime.UtcNow;
        await _sessionRepository.DeleteExpiredAsync(now, cancellationToken);

        var sessionToken = SecretToken.Create();
        var session = new UserSession(user.Id, SecretToken.Hash(sessionToken), now);
        await _sessionRepository.AddAsync(session, cancellationToken);
        await _sessionRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(new SessionDto(
            LoginResultDto.For(user, _jwtTokenGenerator.Generate(user)), sessionToken, session.ExpiresAtUtc));
    }
}
