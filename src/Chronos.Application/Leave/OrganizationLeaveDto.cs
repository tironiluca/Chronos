namespace Chronos.Application.Leave;

// One company in the group overview, also when nobody there is away.
public record OrganizationLeaveDto(Guid OrganizationId, string OrganizationName, IReadOnlyList<GroupLeaveDto> Leave);

public record GroupLeaveDto(Guid Id, string RequesterName, string Type, DateOnly StartDate, DateOnly EndDate, string Status);
