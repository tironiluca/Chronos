import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiResource } from './api-resource';
import { CreatedInvitationDto, InvitationDto, InviteUserPayload } from './invitation.model';

// Admin only, always for the caller's own organization.
@Injectable({ providedIn: 'root' })
export class InvitationService {
  private readonly http = inject(HttpClient);

  invitationsResource() {
    return apiResource<InvitationDto[]>(() => '/api/invitations');
  }

  invite(payload: InviteUserPayload) {
    return this.http.post<CreatedInvitationDto>('/api/invitations', payload);
  }

  withdraw(id: string) {
    return this.http.delete<void>(`/api/invitations/${id}`);
  }
}
