export type LeaveType = 'Vacation' | 'SickLeave' | 'Unpaid' | 'Compensatory';
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

const TYPE_LABELS: Record<string, string> = {
  Vacation: 'Vacation',
  SickLeave: 'Sick leave',
  Unpaid: 'Unpaid leave',
  Compensatory: 'Compensatory time'
} satisfies Record<LeaveType, string>;

export function leaveTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

export interface LeaveRequestDto {
  id: string;
  organizationId: string;
  requesterId: string;
  type: LeaveType;
  startDate: string; // ISO date
  endDate: string; // ISO date
  status: LeaveStatus;
  approverId: string | null;
  rejectionReason: string | null;
}

// One company in the group overview. Never a rejected or cancelled request.
export interface OrganizationLeaveDto {
  organizationId: string;
  organizationName: string;
  leave: GroupLeaveDto[];
}

export interface GroupLeaveDto {
  id: string;
  requesterName: string;
  type: LeaveType;
  startDate: string; // ISO date
  endDate: string; // ISO date
  status: LeaveStatus;
}

// organizationId/requesterId are NOT sent by the client: the server derives both from the
// caller's JWT (see LeaveEndpoints.MapLeaveEndpoints), so a user can only ever create a
// request for themselves in their own organization.
export interface CreateLeaveRequestPayload {
  type: LeaveType;
  startDate: string;
  endDate: string;
}
