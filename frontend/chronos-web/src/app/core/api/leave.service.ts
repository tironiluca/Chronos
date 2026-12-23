import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiResource } from './api-resource';
import { CreateLeaveRequestPayload, LeaveRequestDto, OrganizationLeaveDto } from './leave.model';

@Injectable({ providedIn: 'root' })
export class LeaveService {
  private readonly http = inject(HttpClient);

  // The caller's own requests, or the whole organization's for an Approver/Admin. The server
  // decides from the JWT, so there is no parameter here to get wrong.
  leaveRequestsResource() {
    return apiResource<LeaveRequestDto[]>(() => '/api/leave-requests');
  }

  // Every company's, for a group Admin. The server refuses anyone else.
  groupLeaveResource(period: () => { from: string; to: string }) {
    return apiResource<OrganizationLeaveDto[]>(() => `/api/leave-requests/group?from=${period().from}&to=${period().to}`);
  }

  create(payload: CreateLeaveRequestPayload) {
    return this.http.post<string>('/api/leave-requests', payload);
  }

  // approverId is derived server-side from the caller's JWT (see LeaveEndpoints), so it is
  // not something the client passes -- it always means "the currently logged-in user".
  approve(leaveRequestId: string) {
    return this.http.post<void>(`/api/leave-requests/${leaveRequestId}/approve`, {});
  }

  reject(leaveRequestId: string, reason: string) {
    return this.http.post<void>(`/api/leave-requests/${leaveRequestId}/reject`, { reason });
  }

  cancel(leaveRequestId: string) {
    return this.http.post<void>(`/api/leave-requests/${leaveRequestId}/cancel`, {});
  }
}
