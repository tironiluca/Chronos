using Chronos.Application.Common;
using Chronos.Application.Users;
using Chronos.Application.Users.Commands.Login;
using Chronos.Application.Users.Commands.PromoteUserRole;
using Chronos.Application.Users.Commands.RegisterUser;
using Chronos.Domain.Users;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Users;

public class RegisterUserCommandHandlerTests
{
    private const string Token = "token";
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IInvitationRepository _invitationRepository = Substitute.For<IInvitationRepository>();
    private readonly IPasswordHasher _passwordHasher = Substitute.For<IPasswordHasher>();

    private Task<Result<Guid>> RegisterAsync() =>
        new RegisterUserCommandHandler(_userRepository, _invitationRepository, _passwordHasher)
            .Handle(new RegisterUserCommand(Token, "Luca", "SuperSecret1"), CancellationToken.None);

    private Invitation Invite(DateTime expiresAtUtc)
    {
        var invitation = new Invitation(Guid.NewGuid(), "luca@example.com", UserRole.Approver, SecretToken.Hash(Token), expiresAtUtc);
        _invitationRepository.GetByTokenHashAsync(SecretToken.Hash(Token), Arg.Any<CancellationToken>()).Returns(invitation);
        return invitation;
    }

    [Fact]
    public async Task Handle_WithAnInvitation_CreatesTheInvitedUserAndUsesItUp()
    {
        var invitation = Invite(DateTime.UtcNow.AddDays(1));
        _passwordHasher.Hash("SuperSecret1").Returns("hashed-value");

        var result = await RegisterAsync();

        result.IsSuccess.Should().BeTrue();
        await _userRepository.Received(1).AddAsync(
            Arg.Is<User>(u => u.OrganizationId == invitation.OrganizationId && u.Email == "luca@example.com"
                && u.PasswordHash == "hashed-value" && u.Role == UserRole.Approver),
            Arg.Any<CancellationToken>());
        _invitationRepository.Received(1).Remove(invitation);
    }

    [Fact]
    public async Task Handle_WithAnUnknownOrExpiredInvitation_GivesTheSameAnswerWithoutPersisting()
    {
        var unknown = await RegisterAsync();
        Invite(DateTime.UtcNow.AddMinutes(-1));
        var expired = await RegisterAsync();

        unknown.IsSuccess.Should().BeFalse();
        expired.Error.Should().Be(unknown.Error);
        await _userRepository.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithAlreadyRegisteredEmail_ReturnsFailureWithoutHashingPassword()
    {
        Invite(DateTime.UtcNow.AddDays(1));
        _userRepository.GetByEmailAsync("luca@example.com", Arg.Any<CancellationToken>())
            .Returns(new User(Guid.NewGuid(), "luca@example.com", "Luca", "existing-hash"));

        var result = await RegisterAsync();

        result.IsSuccess.Should().BeFalse();
        _passwordHasher.DidNotReceive().Hash(Arg.Any<string>());
        await _userRepository.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }
}

public class LoginCommandHandlerTests
{
    private readonly IUserSessionRepository _sessionRepository = Substitute.For<IUserSessionRepository>();

    [Fact]
    public async Task Handle_WithCorrectCredentials_ReturnsTokenFromGenerator()
    {
        var user = new User(Guid.NewGuid(), "luca@example.com", "Luca", "stored-hash", UserRole.Approver);
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByEmailAsync("luca@example.com", Arg.Any<CancellationToken>()).Returns(user);
        var passwordHasher = Substitute.For<IPasswordHasher>();
        passwordHasher.Verify("stored-hash", "correct-password").Returns(true);
        var tokenGenerator = Substitute.For<IJwtTokenGenerator>();
        var expiresAt = DateTime.UtcNow.AddHours(1);
        tokenGenerator.Generate(user).Returns(new AuthTokenDto("jwt-token", expiresAt));
        var handler = new LoginCommandHandler(userRepository, _sessionRepository, passwordHasher, tokenGenerator);

        var result = await handler.Handle(new LoginCommand("luca@example.com", "correct-password"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value!.Login.Token.Should().Be("jwt-token");
        result.Value.Login.Role.Should().Be("Approver");
        await _sessionRepository.Received(1).AddAsync(
            Arg.Is<UserSession>(s => s.UserId == user.Id && s.TokenHash == SecretToken.Hash(result.Value.SessionToken)),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithWrongPassword_ReturnsFailureWithoutGeneratingToken()
    {
        var user = new User(Guid.NewGuid(), "luca@example.com", "Luca", "stored-hash");
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByEmailAsync("luca@example.com", Arg.Any<CancellationToken>()).Returns(user);
        var passwordHasher = Substitute.For<IPasswordHasher>();
        passwordHasher.Verify("stored-hash", "wrong-password").Returns(false);
        var tokenGenerator = Substitute.For<IJwtTokenGenerator>();
        var handler = new LoginCommandHandler(userRepository, _sessionRepository, passwordHasher, tokenGenerator);

        var result = await handler.Handle(new LoginCommand("luca@example.com", "wrong-password"), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        tokenGenerator.DidNotReceive().Generate(Arg.Any<User>());
        await _sessionRepository.DidNotReceive().AddAsync(Arg.Any<UserSession>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithUnknownEmail_ReturnsSameFailureAsWrongPassword()
    {
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByEmailAsync("ghost@example.com", Arg.Any<CancellationToken>()).Returns((User?)null);
        var passwordHasher = Substitute.For<IPasswordHasher>();
        var tokenGenerator = Substitute.For<IJwtTokenGenerator>();
        var handler = new LoginCommandHandler(userRepository, _sessionRepository, passwordHasher, tokenGenerator);

        var result = await handler.Handle(new LoginCommand("ghost@example.com", "whatever"), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error.Should().Be("Invalid email or password.");
    }
}

public class PromoteUserRoleCommandHandlerTests
{
    [Fact]
    public async Task Handle_WithUserInCallerOrganization_ChangesRoleAndPersists()
    {
        var organizationId = Guid.NewGuid();
        var user = new User(organizationId, "employee@example.com", "Employee", "hash");
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        var handler = new PromoteUserRoleCommandHandler(userRepository);

        var result = await handler.Handle(
            new PromoteUserRoleCommand(organizationId, user.Id, UserRole.Approver), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        user.Role.Should().Be(UserRole.Approver);
        await userRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithUnknownUser_ReturnsFailureWithoutSaving()
    {
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByIdAsync(Arg.Any<Guid>(), Arg.Any<CancellationToken>()).Returns((User?)null);
        var handler = new PromoteUserRoleCommandHandler(userRepository);

        var result = await handler.Handle(
            new PromoteUserRoleCommand(Guid.NewGuid(), Guid.NewGuid(), UserRole.Admin), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        await userRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithUserInDifferentOrganization_ReturnsFailureWithoutSaving()
    {
        var user = new User(Guid.NewGuid(), "employee@example.com", "Employee", "hash");
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        var handler = new PromoteUserRoleCommandHandler(userRepository);

        var result = await handler.Handle(
            new PromoteUserRoleCommand(Guid.NewGuid(), user.Id, UserRole.Admin), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        user.Role.Should().Be(UserRole.Employee);
        await userRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
