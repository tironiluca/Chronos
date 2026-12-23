using Chronos.Domain.Leave;

namespace Chronos.Application.Leave;

public interface ILeaveRequestRepository
{
    Task<LeaveRequest?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<LeaveRequest>> GetByOrganizationAsync(Guid organizationId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<LeaveRequest>> GetByRequesterAsync(Guid organizationId, Guid requesterId, CancellationToken cancellationToken = default);

    // Every organization's, for the group overview: what overlaps the period and is or may become an absence.
    Task<IReadOnlyList<LeaveRequest>> GetPendingOrApprovedAsync(DateOnly from, DateOnly to, CancellationToken cancellationToken = default);

    Task AddAsync(LeaveRequest leaveRequest, CancellationToken cancellationToken = default);
    Task SaveChangesAsync(CancellationToken cancellationToken = default);
}
