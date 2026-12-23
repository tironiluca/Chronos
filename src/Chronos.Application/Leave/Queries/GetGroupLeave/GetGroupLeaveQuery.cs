using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Queries.GetGroupLeave;

// The one query that isn't scoped to the caller's organization: only for group Admins (see LeaveEndpoints).
public record GetGroupLeaveQuery(DateOnly From, DateOnly To) : IRequest<Result<IReadOnlyList<OrganizationLeaveDto>>>;
