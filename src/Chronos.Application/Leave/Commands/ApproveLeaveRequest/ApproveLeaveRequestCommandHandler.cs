using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Commands.ApproveLeaveRequest;

public class ApproveLeaveRequestCommandHandler : IRequestHandler<ApproveLeaveRequestCommand, Result>
{
    private readonly ILeaveRequestRepository _leaveRequestRepository;

    public ApproveLeaveRequestCommandHandler(ILeaveRequestRepository leaveRequestRepository)
    {
        _leaveRequestRepository = leaveRequestRepository;
    }

    public async Task<Result> Handle(ApproveLeaveRequestCommand request, CancellationToken cancellationToken)
    {
        var leaveRequest = await _leaveRequestRepository.GetByIdAsync(request.LeaveRequestId, cancellationToken);
        // Same failure for "not found" and "belongs to another organization" -- roles are only
        // meaningful inside the caller's own org, so an Approver/Admin elsewhere must neither act
        // on this request nor learn that it exists.
        if (leaveRequest is null || leaveRequest.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Leave request '{request.LeaveRequestId}' was not found.");

        try
        {
            leaveRequest.Approve(request.ApproverId);
        }
        catch (InvalidOperationException ex)
        {
            // Domain invariant violation (e.g. not Pending) -- surfaced as a client error, not a 500.
            return Result.Failure(ex.Message);
        }

        await _leaveRequestRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
