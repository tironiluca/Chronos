using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Queries.GetLeaveRequestsByOrganization;

// CallerCanReview (Approver/Admin) sees the whole organization; anyone else only their own requests.
public record GetLeaveRequestsByOrganizationQuery(Guid OrganizationId, Guid CallerId, bool CallerCanReview)
    : IRequest<Result<IReadOnlyList<LeaveRequestDto>>>;
