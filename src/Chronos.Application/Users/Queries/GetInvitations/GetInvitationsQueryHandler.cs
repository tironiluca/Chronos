using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Queries.GetInvitations;

public class GetInvitationsQueryHandler : IRequestHandler<GetInvitationsQuery, Result<IReadOnlyList<InvitationDto>>>
{
    private readonly IInvitationRepository _invitationRepository;

    public GetInvitationsQueryHandler(IInvitationRepository invitationRepository)
    {
        _invitationRepository = invitationRepository;
    }

    // Expired ones too, so an Admin can see who never joined and invite them again.
    public async Task<Result<IReadOnlyList<InvitationDto>>> Handle(GetInvitationsQuery request, CancellationToken cancellationToken)
    {
        var invitations = await _invitationRepository.GetByOrganizationAsync(request.CallerOrganizationId, cancellationToken);
        return Result.Success<IReadOnlyList<InvitationDto>>(invitations
            .OrderBy(i => i.Email, StringComparer.Ordinal)
            .Select(i => new InvitationDto(i.Id, i.Email, i.Role.ToString(), i.ExpiresAtUtc))
            .ToList());
    }
}
