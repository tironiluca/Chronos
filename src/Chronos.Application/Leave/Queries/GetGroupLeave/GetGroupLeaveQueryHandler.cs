using Chronos.Application.Common;
using Chronos.Application.Organizations;
using Chronos.Application.Users;
using MediatR;

namespace Chronos.Application.Leave.Queries.GetGroupLeave;

public class GetGroupLeaveQueryHandler : IRequestHandler<GetGroupLeaveQuery, Result<IReadOnlyList<OrganizationLeaveDto>>>
{
    private readonly IOrganizationRepository _organizationRepository;
    private readonly ILeaveRequestRepository _leaveRequestRepository;
    private readonly IUserRepository _userRepository;

    public GetGroupLeaveQueryHandler(
        IOrganizationRepository organizationRepository, ILeaveRequestRepository leaveRequestRepository, IUserRepository userRepository)
    {
        _organizationRepository = organizationRepository;
        _leaveRequestRepository = leaveRequestRepository;
        _userRepository = userRepository;
    }

    public async Task<Result<IReadOnlyList<OrganizationLeaveDto>>> Handle(GetGroupLeaveQuery request, CancellationToken cancellationToken)
    {
        // Rejected and cancelled requests are left out: nobody is away, and the reasons are between a
        // person and their own company.
        var leave = await _leaveRequestRepository.GetPendingOrApprovedAsync(request.From, request.To, cancellationToken);
        var requesterIds = leave.Select(l => l.RequesterId).Distinct().ToList();
        var names = (await _userRepository.GetByIdsAsync(requesterIds, cancellationToken)).ToDictionary(u => u.Id, u => u.DisplayName);
        var leaveByOrganization = leave.ToLookup(l => l.OrganizationId);

        var organizations = await _organizationRepository.GetAllAsync(cancellationToken);
        var dtos = organizations
            .OrderBy(o => o.Name)
            .ThenBy(o => o.Id)
            .Select(o => new OrganizationLeaveDto(o.Id, o.Name, leaveByOrganization[o.Id]
                // Someone deleted straight from the database shouldn't take the whole page down.
                .Select(l => new GroupLeaveDto(
                    l.Id, names.GetValueOrDefault(l.RequesterId, "Unknown person"), l.Type.ToString(), l.StartDate, l.EndDate, l.Status.ToString()))
                .OrderBy(l => l.StartDate)
                .ThenBy(l => l.RequesterName)
                .ThenBy(l => l.Id)
                .ToList()))
            .ToList();

        return Result.Success<IReadOnlyList<OrganizationLeaveDto>>(dtos);
    }
}
