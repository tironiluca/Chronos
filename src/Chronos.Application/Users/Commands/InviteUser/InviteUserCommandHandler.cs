using Chronos.Application.Common;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Users.Commands.InviteUser;

public class InviteUserCommandHandler : IRequestHandler<InviteUserCommand, Result<CreatedInvitationDto>>
{
    private readonly IInvitationRepository _invitationRepository;
    private readonly IUserRepository _userRepository;

    public InviteUserCommandHandler(IInvitationRepository invitationRepository, IUserRepository userRepository)
    {
        _invitationRepository = invitationRepository;
        _userRepository = userRepository;
    }

    public async Task<Result<CreatedInvitationDto>> Handle(InviteUserCommand request, CancellationToken cancellationToken)
    {
        // An email that has an account in another organization is accepted here like any other: saying
        // so would tell an Admin who works elsewhere. The person finds out when they use the link.
        var existing = await _userRepository.GetByEmailAsync(request.Email, cancellationToken);
        if (existing is not null && existing.OrganizationId == request.CallerOrganizationId)
            return Result.Failure<CreatedInvitationDto>($"'{existing.Email}' already belongs to your organization.");

        var token = InvitationToken.Create();
        var invitation = new Invitation(
            request.CallerOrganizationId, request.Email, request.Role, InvitationToken.Hash(token), DateTime.UtcNow + Invitation.Lifetime);

        // Inviting someone again replaces their link: that is how an Admin renews an expired or lost one.
        var open = await _invitationRepository.GetByOrganizationAsync(request.CallerOrganizationId, cancellationToken);
        foreach (var previous in open.Where(i => i.Email == invitation.Email))
            _invitationRepository.Remove(previous);

        await _invitationRepository.AddAsync(invitation, cancellationToken);
        await _invitationRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(new CreatedInvitationDto(invitation.Id, token, invitation.ExpiresAtUtc));
    }
}
