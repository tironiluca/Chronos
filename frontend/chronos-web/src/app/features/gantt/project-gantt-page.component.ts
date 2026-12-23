import { Component, WritableSignal, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui/icon.component';
import { formatDate } from '../../shared/format';
import { AuthService } from '../../core/auth/auth.service';
import { ProjectAction } from '../../core/api/project.model';
import { ProjectService } from '../../core/api/project.service';
import { BoardService } from '../../core/api/board.service';
import { UserService } from '../../core/api/user.service';
import { GanttChartComponent, GanttDateChange, GanttProgressChange } from './gantt-chart.component';
import { GanttTaskEditorComponent, TaskDependencyDraft } from './gantt-task-editor.component';
import { ProjectEditorComponent, ProjectNameChange } from '../projects/project-editor.component';
import { ProjectStatusComponent } from '../projects/project-status.component';
import { Observable } from 'rxjs';
import { errorMessage } from '../../shared/http-error';

// Routed at /projects/:projectId/gantt (see app.routes.ts) -- projectId arrives via
// withComponentInputBinding. Loads the project (GET /api/projects/{id}) and hands its tasks to
// GanttChartComponent, which stays a pure renderer. Cross-links to every Kanban board linked
// to this project (Board.ProjectId), and each board links back here.
@Component({
  selector: 'chronos-project-gantt-page',
  imports: [GanttChartComponent, GanttTaskEditorComponent, ProjectEditorComponent, ProjectStatusComponent, RouterLink, IconComponent],
  template: `
    <div class="page">
      @if (resource.isLoading() && !resource.value()) {
        <p class="empty-state">Loading project…</p>
      }
      @if (resource.error()) {
        <p class="error">Could not load project.</p>
      }
      @if (resource.value(); as project) {
        <header class="page-header">
          <div>
            <a class="back-link" routerLink="/projects"><chronos-icon name="chevron-left" [size]="16" /> All projects</a>
            <h1>{{ project.code }} — {{ project.name }}</h1>
            <p class="page-subtitle">
              <chronos-project-status [status]="project.status" />
              {{ project.tasks.length }} {{ project.tasks.length === 1 ? 'task' : 'tasks' }} · starts {{ dateLabel(project.startDate) }}
              @if (project.endDate) { · ended {{ dateLabel(project.endDate) }} }
            </p>
          </div>
          <div class="page-actions">
            <button type="button" [attr.aria-expanded]="showProjectForm()" (click)="showProjectForm.set(!showProjectForm())">
              <chronos-icon [name]="showProjectForm() ? 'close' : 'edit'" [size]="17" /> Edit project
            </button>
            @if (project.tasks.length > 0) {
              <button type="button" class="btn-primary" [attr.aria-expanded]="showTaskForm()" (click)="showTaskForm.set(!showTaskForm())">
                <chronos-icon [name]="showTaskForm() ? 'close' : 'plus'" [size]="17" /> New task
              </button>
            }
          </div>
        </header>

        @if (showProjectForm()) {
          <chronos-project-editor
            [project]="project"
            [boardCount]="linkedBoards().length"
            [canDelete]="authService.hasRole('Admin')"
            [error]="projectError()"
            (rename)="renameProject(project.id, $event)"
            (startDateChange)="changeProjectStartDate(project.id, $event)"
            (statusChange)="changeProjectStatus(project.id, $event)"
            (complete)="completeProject(project.id, $event)"
            (delete)="deleteProject(project.id)" />
        }

        @if (showTaskForm() || project.tasks.length === 0) {
        <section class="card">
          <div class="card-header"><h2>New task</h2></div>
          <form class="form-grid" (submit)="onCreateTask($event, project.id)">
            <label>
              Task name
              <input type="text" placeholder="Install PLC" [value]="taskName()" (input)="taskName.set($any($event.target).value)" />
            </label>
            <label>
              Start
              <input type="date" aria-label="Start date" [value]="taskStart()" (input)="taskStart.set($any($event.target).value)" />
            </label>
            <label>
              End
              <input type="date" aria-label="End date" [value]="taskEnd()" (input)="taskEnd.set($any($event.target).value)" />
            </label>
            <button type="submit" [disabled]="submitting()"><chronos-icon name="plus" [size]="17" /> Add task</button>
            @if (error()) {
              <p class="error">{{ error() }}</p>
            }
          </form>
        </section>
        }

        @if (project.tasks.length > 0) {
          <section class="card card-flush">
            <div class="chart-head">
              <h2>Timeline</h2>
              <span class="item-meta hint">Drag a bar to reschedule, or its handle to set progress.</span>
            </div>
            <chronos-gantt-chart
              [tasks]="tasks()"
              (dateChange)="onChartDateChange(project.id, $event)"
              (progressChange)="onChartProgressChange(project.id, $event)" />
          </section>

          <section class="card card-flush">
            <div class="chart-head">
              <h2>Tasks</h2>
              <span class="item-meta">Tap a task to edit it.</span>
            </div>
            @for (task of tasks(); track task.id) {
              <chronos-gantt-task-editor
                [task]="task"
                [tasks]="tasks()"
                [users]="directory.value() ?? []"
                (assign)="assignTask(project.id, task.id, $event)"
                (rename)="renameTask(project.id, task.id, $event)"
                (delete)="deleteTask(project.id, task.id)"
                (reschedule)="rescheduleTask(project.id, task.id, $event.startDate, $event.endDate)"
                (progress)="updateProgress(project.id, task.id, $event)"
                (addDependency)="addDependency(project.id, task.id, $event)"
                (removeDependency)="removeDependency(project.id, task.id, $event)" />
            }
            @if (editError()) {
              <p class="error edit-error">{{ editError() }}</p>
            }
          </section>
        } @else {
          <div class="card empty">
            <span class="empty-icon"><chronos-icon name="projects" /></span>
            <strong>No tasks yet — add one above.</strong>
            <p>Tasks appear on the timeline, where you can drag them to reschedule.</p>
          </div>
        }

        <section class="card">
          <div class="card-header"><h2>Linked Kanban boards</h2></div>
          @for (board of linkedBoards(); track board.id) {
            <div class="item-row">
              <span class="item-main">
                <span class="icon-tile"><chronos-icon name="boards" [size]="17" /></span>
                <span class="item-title">{{ board.name }}</span>
              </span>
              <a class="btn btn-sm" routerLink="/boards" [queryParams]="{ boardId: board.id }">Open board ›</a>
            </div>
          } @empty {
            <p class="empty-state">No boards linked to this project.</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .chart-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      flex-wrap: wrap;
      padding: var(--space-4) var(--space-5) var(--space-3);
      border-bottom: 1px solid var(--color-border-light);

      h2 {
        margin: 0;
      }

      @media (max-width: 767px) {
        padding: var(--space-3) var(--space-4);
      }
    }

    chronos-gantt-chart ::ng-deep .gantt-container {
      border: none;
      border-radius: 0;
      box-shadow: none;
      padding: 0;
    }

    chronos-gantt-task-editor:last-of-type ::ng-deep .task-editor {
      border-bottom: none;
    }

    .edit-error {
      margin: 0;
      padding: var(--space-3) var(--space-4);
    }

    @media (pointer: coarse), (max-width: 767px) {
      .hint {
        display: none;
      }
    }
  `
})
export class ProjectGanttPageComponent {
  projectId = input.required<string>();

  protected readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly projectService = inject(ProjectService);
  private readonly boardService = inject(BoardService);
  private readonly userService = inject(UserService);

  protected readonly resource = this.projectService.projectResource(() => this.projectId());
  private readonly boards = this.boardService.boardsResource();
  protected readonly directory = this.userService.directoryResource();
  protected readonly linkedBoards = computed(() =>
    (this.boards.value() ?? []).filter((board) => board.projectId === this.projectId())
  );

  // Chart rows and the task list follow start date (then name), not API order.
  protected readonly tasks = computed(() =>
    [...(this.resource.value()?.tasks ?? [])].sort(
      (a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name)
    )
  );
  // Per project: the router keeps this page when only the id in the address changes.
  protected readonly showProjectForm = linkedSignal({ source: this.projectId, computation: () => false });
  protected readonly projectError = linkedSignal<string, string | null>({ source: this.projectId, computation: () => null });
  protected readonly showTaskForm = signal(false);
  protected readonly taskName = signal('');
  protected readonly taskStart = signal('');
  protected readonly taskEnd = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly editError = signal<string | null>(null);

  protected dateLabel(iso: string): string {
    return formatDate(iso);
  }

  renameProject(projectId: string, change: ProjectNameChange): void {
    this.mutate(this.projectService.rename(projectId, change), 'Could not rename project.', this.projectError);
  }

  changeProjectStartDate(projectId: string, startDate: string): void {
    this.mutate(this.projectService.changeStartDate(projectId, { startDate }), 'Could not change the start date.', this.projectError);
  }

  changeProjectStatus(projectId: string, action: ProjectAction): void {
    this.mutate(this.projectService.changeStatus(projectId, action), 'Could not change the status.', this.projectError);
  }

  completeProject(projectId: string, endDate: string): void {
    this.mutate(this.projectService.complete(projectId, { endDate }), 'Could not complete project.', this.projectError);
  }

  deleteProject(projectId: string): void {
    this.projectError.set(null);
    this.projectService.delete(projectId).subscribe({
      next: () => void this.router.navigate(['/projects']),
      error: (err) => this.projectError.set(errorMessage(err, 'Could not delete project.'))
    });
  }

  // userId null unassigns. Feeds the resource-availability view (AssignedTasks per user).
  assignTask(projectId: string, taskId: string, userId: string | null): void {
    this.mutate(this.projectService.assignTaskUser(projectId, taskId, { userId }), 'Could not assign task.');
  }

  renameTask(projectId: string, taskId: string, name: string): void {
    this.mutate(this.projectService.renameTask(projectId, taskId, { name }), 'Could not rename task.');
  }

  deleteTask(projectId: string, taskId: string): void {
    this.mutate(this.projectService.deleteTask(projectId, taskId), 'Could not delete task.');
  }

  rescheduleTask(projectId: string, taskId: string, startDate: string, endDate: string): void {
    this.mutate(this.projectService.rescheduleTask(projectId, taskId, { startDate, endDate }), 'Could not reschedule task.');
  }

  updateProgress(projectId: string, taskId: string, progressPercent: number): void {
    this.mutate(this.projectService.updateTaskProgress(projectId, taskId, { progressPercent }), 'Could not update progress.');
  }

  addDependency(projectId: string, taskId: string, draft: TaskDependencyDraft): void {
    this.mutate(this.projectService.addTaskDependency(projectId, taskId, draft), 'Could not add dependency.');
  }

  removeDependency(projectId: string, taskId: string, predecessorTaskId: string): void {
    this.mutate(this.projectService.removeTaskDependency(projectId, taskId, predecessorTaskId), 'Could not remove dependency.');
  }

  onChartDateChange(projectId: string, change: GanttDateChange): void {
    this.rescheduleTask(projectId, change.taskId, change.startDate, change.endDate);
  }

  onChartProgressChange(projectId: string, change: GanttProgressChange): void {
    this.updateProgress(projectId, change.taskId, change.progressPercent);
  }

  // Reloads on failure too: a rejected chart drag must snap the bar back to the server's dates,
  // since Frappe has already moved it on screen.
  private mutate(request: Observable<unknown>, fallbackError: string, error: WritableSignal<string | null> = this.editError): void {
    error.set(null);
    request.subscribe({
      next: () => this.resource.reload(),
      error: (err) => {
        error.set(errorMessage(err, fallbackError));
        this.resource.reload();
      }
    });
  }

  onCreateTask(event: Event, projectId: string): void {
    event.preventDefault();
    if (!this.taskName() || !this.taskStart() || !this.taskEnd()) {
      this.error.set('Name, start and end date are required.');
      return;
    }
    if (this.taskEnd() < this.taskStart()) {
      this.error.set('End date cannot precede start date.');
      return;
    }

    this.error.set(null);
    this.submitting.set(true);
    this.projectService
      .createTask(projectId, { name: this.taskName(), startDate: this.taskStart(), endDate: this.taskEnd(), parentTaskId: null })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.taskName.set('');
          this.resource.reload();
        },
        error: (err) => {
          this.submitting.set(false);
          this.error.set(errorMessage(err, 'Could not create task.'));
        }
      });
  }
}
