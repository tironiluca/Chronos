using Chronos.Application.Common;
using Chronos.Application.Organizations;
using Chronos.Application.Users.Commands.RegisterUser;
using MediatR;

namespace Chronos.Application.Users.Queries.GetInvitationByToken;

public class GetInvitationByTokenQueryHandler : IRequestHandler<GetInvitationByTokenQuery, Result<InvitationPreviewDto>>
{
    private readonly IInvitationRepository _invitationRepository;
    private readonly IOrganizationRepository _organizationRepository;

    public GetInvitationByTokenQueryHandler(IInvitationRepository invitationRepository, IOrganizationRepository organizationRepository)
    {
        _invitationRepository = invitationRepository;
        _organizationRepository = organizationRepository;
    }

    public async Task<Result<InvitationPreviewDto>> Handle(GetInvitationByTokenQuery request, CancellationToken cancellationToken)
    {
        var invitation = await _invitationRepository.GetByTokenHashAsync(InvitationToken.Hash(request.Token), cancellationToken);
        if (invitation is null || invitation.IsExpired(DateTime.UtcNow))
            return Result.Failure<InvitationPreviewDto>(RegisterUserCommandHandler.InvalidInvitation);

        var organization = await _organizationRepository.GetByIdAsync(invitation.OrganizationId, cancellationToken);
        return organization is null
            ? Result.Failure<InvitationPreviewDto>(RegisterUserCommandHandler.InvalidInvitation)
            : Result.Success(new InvitationPreviewDto(organization.Name, invitation.Email));
    }
}
