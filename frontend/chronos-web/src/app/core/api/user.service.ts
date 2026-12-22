import { Injectable } from '@angular/core';
import { apiResource } from './api-resource';
import { UserDirectoryEntryDto } from './user.model';

@Injectable({ providedIn: 'root' })
export class UserService {
  // Any org member -- the caller's own organization, id/display name/department only. Feeds
  // assignee pickers (Kanban cards, Gantt tasks).
  directoryResource() {
    return apiResource<UserDirectoryEntryDto[]>(() => '/api/users/directory');
  }
}
