using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Leave.Commands.RejectLeaveRequest;

public class RejectLeaveRequestCommandHandler : IRequestHandler<RejectLeaveRequestCommand, Result>
{
    private readonly ILeaveRequestRepository _leaveRequestRepository;

    public RejectLeaveRequestCommandHandler(ILeaveRequestRepository leaveRequestRepository)
    {
        _leaveRequestRepository = leaveRequestRepository;
    }

    public async Task<Result> Handle(RejectLeaveRequestCommand request, CancellationToken cancellationToken)
    {
        var leaveRequest = await _leaveRequestRepository.GetByIdAsync(request.LeaveRequestId, cancellationToken);
        // Same failure for "not found" and "belongs to another organization" -- roles are only
        // meaningful inside the caller's own org, so an Approver/Admin elsewhere must neither act
        // on this request nor learn that it exists.
        if (leaveRequest is null || leaveRequest.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Leave request '{request.LeaveRequestId}' was not found.");

        try
        {
            leaveRequest.Reject(request.ApproverId, request.Reason);
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return Result.Failure(ex.Message);
        }

        await _leaveRequestRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
