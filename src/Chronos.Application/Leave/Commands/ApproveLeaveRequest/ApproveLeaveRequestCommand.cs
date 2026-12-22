using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Commands.ApproveLeaveRequest;

public record ApproveLeaveRequestCommand(Guid CallerOrganizationId, Guid LeaveRequestId, Guid ApproverId) : IRequest<Result>;
