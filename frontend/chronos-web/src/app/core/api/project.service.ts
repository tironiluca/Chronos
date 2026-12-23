import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiResource } from './api-resource';
import {
  AddGanttTaskDependencyPayload,
  AssignGanttTaskUserPayload,
  ChangeProjectStartDatePayload,
  CompleteProjectPayload,
  CreateGanttTaskPayload,
  CreateProjectPayload,
  ProjectAction,
  ProjectDto,
  RenameGanttTaskPayload,
  RenameProjectPayload,
  RescheduleGanttTaskPayload,
  UpdateGanttTaskProgressPayload
} from './project.model';

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);

  // Always the caller's own organization; each project carries its tasks inline (see
  // ProjectDto server-side), which is what the project x ISO-week load grid buckets.
  projectsResource() {
    return apiResource<ProjectDto[]>(() => '/api/projects');
  }

  // Re-fetches automatically whenever the reactive projectId source changes. A null/empty id maps
  // to undefined, which apiResource treats as "don't fetch".
  projectResource(projectId: () => string | null) {
    return apiResource<ProjectDto>(() => {
      const id = projectId();
      return id ? `/api/projects/${id}` : undefined;
    });
  }

  create(payload: CreateProjectPayload) {
    return this.http.post<string>('/api/projects', payload);
  }

  rename(projectId: string, payload: RenameProjectPayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/name`, payload);
  }

  // Its tasks keep their dates.
  changeStartDate(projectId: string, payload: ChangeProjectStartDatePayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/start-date`, payload);
  }

  changeStatus(projectId: string, action: ProjectAction) {
    return this.http.post<void>(`/api/projects/${projectId}/${action}`, null);
  }

  complete(projectId: string, payload: CompleteProjectPayload) {
    return this.http.post<void>(`/api/projects/${projectId}/complete`, payload);
  }

  // Admins only. Its tasks go with it; its boards stay, and stand alone.
  delete(projectId: string) {
    return this.http.delete<void>(`/api/projects/${projectId}`);
  }

  createTask(projectId: string, payload: CreateGanttTaskPayload) {
    return this.http.post<string>(`/api/projects/${projectId}/tasks`, payload);
  }

  renameTask(projectId: string, taskId: string, payload: RenameGanttTaskPayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/tasks/${taskId}/name`, payload);
  }

  // Other tasks stop depending on it, and cards that point at it stay without the link.
  deleteTask(projectId: string, taskId: string) {
    return this.http.delete<void>(`/api/projects/${projectId}/tasks/${taskId}`);
  }

  assignTaskUser(projectId: string, taskId: string, payload: AssignGanttTaskUserPayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/tasks/${taskId}/assignee`, payload);
  }

  rescheduleTask(projectId: string, taskId: string, payload: RescheduleGanttTaskPayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/tasks/${taskId}/schedule`, payload);
  }

  updateTaskProgress(projectId: string, taskId: string, payload: UpdateGanttTaskProgressPayload) {
    return this.http.patch<void>(`/api/projects/${projectId}/tasks/${taskId}/progress`, payload);
  }

  // The server rejects predecessors outside the project and edges that would close a cycle.
  addTaskDependency(projectId: string, taskId: string, payload: AddGanttTaskDependencyPayload) {
    return this.http.post<string>(`/api/projects/${projectId}/tasks/${taskId}/dependencies`, payload);
  }

  removeTaskDependency(projectId: string, taskId: string, predecessorTaskId: string) {
    return this.http.delete<void>(`/api/projects/${projectId}/tasks/${taskId}/dependencies/${predecessorTaskId}`);
  }
}
