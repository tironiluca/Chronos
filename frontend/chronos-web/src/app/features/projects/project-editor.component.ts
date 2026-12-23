import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { ProjectDto } from '../../core/api/project.model';
import { ConfirmDeleteComponent } from '../../shared/ui/confirm-delete.component';
import { formatDate, todayIso } from '../../shared/format';

export interface ProjectNameChange {
  name: string;
  code: string;
}

// Presentational, like GanttTaskEditorComponent: emits what was asked for, and the page saves it.
@Component({
  selector: 'chronos-project-editor',
  imports: [ConfirmDeleteComponent],
  template: `
    <section class="card">
      <div class="card-header"><h2>Edit project</h2></div>
      <form class="form-grid" (submit)="onRename($event)">
        <label>
          Project name
          <input type="text" maxlength="200" [value]="nameDraft()" (input)="nameDraft.set($any($event.target).value)" />
        </label>
        <label>
          Project code
          <input type="text" maxlength="20" [value]="codeDraft()" (input)="codeDraft.set($any($event.target).value)" />
        </label>
        <button type="submit" [disabled]="!nameDirty()">Save</button>
      </form>

      <div class="status-row">
        @switch (project().status) {
          @case ('Planned') {
            <span class="item-meta">Not started yet.</span>
            <button type="button" (click)="activate.emit()">Start project</button>
          }
          @case ('Active') {
            <label class="end-date">
              Ended on
              <input type="date" [min]="project().startDate" [value]="endDraft()" (input)="endDraft.set($any($event.target).value)" />
            </label>
            <button type="button" [disabled]="!endDraft() || endDraft() < project().startDate" (click)="complete.emit(endDraft())">Complete project</button>
          }
          @case ('Completed') {
            <span class="item-meta">Completed on {{ endLabel() }}.</span>
            <button type="button" (click)="reopen.emit()">Reopen project</button>
          }
        }
        @if (canDelete()) {
          <chronos-confirm-delete class="delete" [name]="project().name" [question]="deleteQuestion()" (confirmed)="delete.emit()" />
        }
      </div>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .status-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      margin-top: var(--space-4);
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-light);
    }

    .end-date {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      white-space: nowrap;
    }

    .delete {
      margin-left: auto;

      @media (max-width: 767px) {
        margin-left: 0;
      }
    }

    .error {
      margin: var(--space-3) 0 0;
    }
  `
})
export class ProjectEditorComponent {
  project = input.required<ProjectDto>();
  boardCount = input(0); // boards that belong to it, which stay when it is deleted
  canDelete = input(false);
  error = input<string | null>(null);

  rename = output<ProjectNameChange>();
  activate = output<void>();
  complete = output<string>(); // the end date
  reopen = output<void>();
  delete = output<void>();

  // Each on its own, so that a reload after another change keeps what was typed and not saved.
  private readonly name = computed(() => this.project().name);
  private readonly code = computed(() => this.project().code);
  private readonly startDate = computed(() => this.project().startDate);

  protected readonly nameDraft = linkedSignal(() => this.name());
  protected readonly codeDraft = linkedSignal(() => this.code());
  // Today, or the start when that is still to come: a project can't end before it.
  protected readonly endDraft = linkedSignal(() => {
    const today = todayIso();
    return today < this.startDate() ? this.startDate() : today;
  });

  protected readonly nameDirty = computed(() => {
    const { name, code } = this.draft();
    return !!name && !!code && (name !== this.name() || code !== this.code());
  });
  protected readonly endLabel = computed(() => formatDate(this.project().endDate ?? this.project().startDate));
  protected readonly deleteQuestion = computed(() => {
    const tasks = this.project().tasks.length;
    const boards = this.boardCount();
    const question = tasks === 0 ? 'Delete this project?' : `Delete this project and its ${tasks === 1 ? 'task' : `${tasks} tasks`}?`;
    if (boards === 0) return question;
    return `${question} Its ${boards === 1 ? 'board stays' : `${boards} boards stay`}, on ${boards === 1 ? 'its' : 'their'} own.`;
  });

  // The server stores codes in upper case, so a change of case alone is none.
  private readonly draft = computed<ProjectNameChange>(() => ({
    name: this.nameDraft().trim(),
    code: this.codeDraft().trim().toUpperCase()
  }));

  protected onRename(event: Event): void {
    event.preventDefault();
    if (this.nameDirty()) this.rename.emit(this.draft());
  }
}
