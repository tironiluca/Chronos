import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiResource } from '../api/api-resource';
import { OrganizationRegistrationDto, RegisterOrganizationPayload } from './organization.model';

@Injectable({ providedIn: 'root' })
export class OrganizationService {
  private readonly http = inject(HttpClient);

  registrationResource() {
    return apiResource<OrganizationRegistrationDto>(() => '/api/organizations/registration');
  }

  register(payload: RegisterOrganizationPayload) {
    return this.http.post<string>('/api/organizations', payload);
  }
}
