using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.RevokeInvitation;

public class RevokeInvitationCommandHandler : IRequestHandler<RevokeInvitationCommand, Result>
{
    private readonly IInvitationRepository _invitationRepository;

    public RevokeInvitationCommandHandler(IInvitationRepository invitationRepository)
    {
        _invitationRepository = invitationRepository;
    }

    public async Task<Result> Handle(RevokeInvitationCommand request, CancellationToken cancellationToken)
    {
        var invitation = await _invitationRepository.GetByIdAsync(request.InvitationId, cancellationToken);

        // Same failure for a missing invitation and another organization's.
        if (invitation is null || invitation.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Invitation '{request.InvitationId}' was not found.");

        _invitationRepository.Remove(invitation);
        await _invitationRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
