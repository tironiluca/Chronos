using Chronos.Application.Common;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Users.Commands.RegisterUser;

public class RegisterUserCommandHandler : IRequestHandler<RegisterUserCommand, Result<Guid>>
{
    // One answer for an unknown, used, withdrawn or expired link.
    public const string InvalidInvitation = "This invitation is no longer valid. Ask an Admin of your organization for a new one.";

    private readonly IUserRepository _userRepository;
    private readonly IInvitationRepository _invitationRepository;
    private readonly IPasswordHasher _passwordHasher;

    public RegisterUserCommandHandler(
        IUserRepository userRepository, IInvitationRepository invitationRepository, IPasswordHasher passwordHasher)
    {
        _userRepository = userRepository;
        _invitationRepository = invitationRepository;
        _passwordHasher = passwordHasher;
    }

    public async Task<Result<Guid>> Handle(RegisterUserCommand request, CancellationToken cancellationToken)
    {
        var invitation = await _invitationRepository.GetByTokenHashAsync(InvitationToken.Hash(request.InvitationToken), cancellationToken);
        if (invitation is null || invitation.IsExpired(DateTime.UtcNow))
            return Result.Failure<Guid>(InvalidInvitation);

        var existing = await _userRepository.GetByEmailAsync(invitation.Email, cancellationToken);
        if (existing is not null)
            return Result.Failure<Guid>($"Email '{invitation.Email}' is already registered.");

        // The organization, email and role are the ones the Admin chose, never the registering client.
        var user = new User(
            invitation.OrganizationId, invitation.Email, request.DisplayName, _passwordHasher.Hash(request.Password), invitation.Role);

        // Saved together (the repositories share one DbContext), so a link can't be used twice.
        await _userRepository.AddAsync(user, cancellationToken);
        _invitationRepository.Remove(invitation);
        await _userRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(user.Id);
    }
}
