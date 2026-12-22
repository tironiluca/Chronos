using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Queries.GetLeaveRequestsByOrganization;

public class GetLeaveRequestsByOrganizationQueryHandler
    : IRequestHandler<GetLeaveRequestsByOrganizationQuery, Result<IReadOnlyList<LeaveRequestDto>>>
{
    private readonly ILeaveRequestRepository _leaveRequestRepository;

    public GetLeaveRequestsByOrganizationQueryHandler(ILeaveRequestRepository leaveRequestRepository)
    {
        _leaveRequestRepository = leaveRequestRepository;
    }

    public async Task<Result<IReadOnlyList<LeaveRequestDto>>> Handle(
        GetLeaveRequestsByOrganizationQuery request, CancellationToken cancellationToken)
    {
        var leaveRequests = await _leaveRequestRepository.GetByOrganizationAsync(request.OrganizationId, cancellationToken);

        // Latest leave first; Id only breaks ties so the order is stable across requests.
        var dtos = leaveRequests
            .OrderByDescending(l => l.StartDate)
            .ThenBy(l => l.Id)
            .Select(l => new LeaveRequestDto(
                l.Id,
                l.OrganizationId,
                l.RequesterId,
                l.Type.ToString(),
                l.StartDate,
                l.EndDate,
                l.Status.ToString(),
                l.ApproverId,
                l.RejectionReason))
            .ToList();

        return Result.Success<IReadOnlyList<LeaveRequestDto>>(dtos);
    }
}
