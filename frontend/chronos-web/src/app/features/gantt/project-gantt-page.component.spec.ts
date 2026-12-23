import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { throwError } from 'rxjs';
import { ProjectGanttPageComponent } from './project-gantt-page.component';
import { GanttChartComponent } from './gantt-chart.component';
import { GanttTaskEditorComponent } from './gantt-task-editor.component';
import { GANTT_RENDERER, GanttChangeHandlers, IGanttRenderer } from './gantt-renderer';
import { UserRole } from '../../core/auth/auth.model';
import { AuthService } from '../../core/auth/auth.service';
import { ProjectEditorComponent } from '../projects/project-editor.component';
import { ProjectService } from '../../core/api/project.service';
import { BoardService } from '../../core/api/board.service';
import { BoardDto } from '../../core/api/board.model';
import { GanttTaskDto } from '../../core/api/project.model';
import { createFakeProjectService, makeProject, makeTask } from '../../testing/fake-project-service';
import { UserService } from '../../core/api/user.service';
import { createFakeUserService } from '../../testing/fake-user-service';

class FakeGanttRenderer implements IGanttRenderer {
  renderedTasks: GanttTaskDto[] | null = null;
  handlers: GanttChangeHandlers | undefined;
  render(_container: HTMLElement, tasks: GanttTaskDto[], handlers?: GanttChangeHandlers): void {
    this.renderedTasks = tasks;
    this.handlers = handlers;
  }
  updateTasks(): void {}
  destroy(): void {}
}

const boards: BoardDto[] = [
  { id: 'board-linked', organizationId: 'org-1', name: 'Line 3 board', projectId: 'p1' },
  { id: 'board-other', organizationId: 'org-1', name: 'Other board', projectId: 'p2' },
  { id: 'board-standalone', organizationId: 'org-1', name: 'Standalone', projectId: null }
];

describe('ProjectGanttPageComponent', () => {
  function setup(tasks: GanttTaskDto[] = [], role: UserRole = 'Employee') {
    const fakeRenderer = new FakeGanttRenderer();
    const fakeProjectService = createFakeProjectService([makeProject({ id: 'p1', code: 'L3U', tasks })]);
    TestBed.overrideComponent(GanttChartComponent, {
      set: { providers: [{ provide: GANTT_RENDERER, useValue: fakeRenderer }] }
    });
    TestBed.configureTestingModule({
      imports: [ProjectGanttPageComponent],
      providers: [
        { provide: ProjectService, useValue: fakeProjectService },
        {
          provide: BoardService,
          useValue: {
            boardsResource: () => ({ value: signal(boards), isLoading: signal(false), error: signal(undefined), reload: jest.fn() })
          }
        },
        { provide: UserService, useValue: createFakeUserService() },
        { provide: AuthService, useValue: { hasRole: (...roles: UserRole[]) => roles.includes(role) } },
        provideRouter([])
      ]
    });
    const fixture = TestBed.createComponent(ProjectGanttPageComponent);
    fixture.componentRef.setInput('projectId', 'p1');
    fixture.detectChanges();
    return { fixture, fakeRenderer, fakeProjectService };
  }

  it('loads the project named by the route param and renders its tasks', () => {
    const task = makeTask({ id: 't1', startDate: '2026-01-05', endDate: '2026-01-10' });
    const { fixture, fakeRenderer, fakeProjectService } = setup([task]);

    expect(fakeProjectService.requestedIds[0]()).toBe('p1');
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('L3U');
    expect(fakeRenderer.renderedTasks).toEqual([task]);
  });

  it('shows an empty state instead of the chart when the project has no tasks', () => {
    const { fixture, fakeRenderer } = setup([]);

    expect(fakeRenderer.renderedTasks).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No tasks yet');
  });

  it('lists only boards linked to this project, deep-linking to each', () => {
    const { fixture } = setup();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.textContent).toContain('Line 3 board');
    expect(element.textContent).not.toContain('Other board');
    expect(element.textContent).not.toContain('Standalone');
    const hrefs = Array.from(element.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/boards?boardId=board-linked');
  });

  it('creates a task and reloads the project', () => {
    const { fixture, fakeProjectService } = setup();
    fixture.componentInstance['taskName'].set('Install PLC');
    fixture.componentInstance['taskStart'].set('2026-01-05');
    fixture.componentInstance['taskEnd'].set('2026-01-10');

    fixture.componentInstance.onCreateTask(new Event('submit'), 'p1');

    expect(fakeProjectService.createTask).toHaveBeenCalledWith('p1', {
      name: 'Install PLC',
      startDate: '2026-01-05',
      endDate: '2026-01-10',
      parentTaskId: null
    });
    expect(fakeProjectService.projectReload).toHaveBeenCalled();
  });

  it('rejects an end date before the start date client-side', () => {
    const { fixture, fakeProjectService } = setup();
    fixture.componentInstance['taskName'].set('Backwards');
    fixture.componentInstance['taskStart'].set('2026-01-10');
    fixture.componentInstance['taskEnd'].set('2026-01-05');

    fixture.componentInstance.onCreateTask(new Event('submit'), 'p1');

    expect(fakeProjectService.createTask).not.toHaveBeenCalled();
    expect(fixture.componentInstance['error']()).toBe('End date cannot precede start date.');
  });

  it('lists tasks with an assignee picker preselected to the current assignee', () => {
    const task = makeTask({ id: 't1', name: 'Install PLC', startDate: '2026-01-05', endDate: '2026-01-10', assignedUserId: 'user-2' });
    const { fixture } = setup([task]);

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[aria-label="Assignee for Install PLC"]');
    expect(select.value).toBe('user-2');
  });

  it('assigns a task and reloads the project', () => {
    const { fixture, fakeProjectService } = setup([makeTask({ id: 't1', startDate: '2026-01-05', endDate: '2026-01-10' })]);

    fixture.componentInstance.assignTask('p1', 't1', 'user-1');

    expect(fakeProjectService.assignTaskUser).toHaveBeenCalledWith('p1', 't1', { userId: 'user-1' });
    expect(fakeProjectService.projectReload).toHaveBeenCalled();
  });

  describe('editing tasks', () => {
    const task = makeTask({ id: 't1', name: 'Install PLC', startDate: '2026-01-05', endDate: '2026-01-10' });

    it('renders one editor per task', () => {
      const { fixture } = setup([task, makeTask({ id: 't2', startDate: '2026-01-12', endDate: '2026-01-14' })]);

      expect(fixture.nativeElement.querySelectorAll('chronos-gantt-task-editor')).toHaveLength(2);
    });

    it('saves a bar dragged on the chart and reloads', () => {
      const { fakeRenderer, fakeProjectService } = setup([task]);

      fakeRenderer.handlers!.dateChange('t1', '2026-01-12', '2026-01-17');

      expect(fakeProjectService.rescheduleTask).toHaveBeenCalledWith('p1', 't1', { startDate: '2026-01-12', endDate: '2026-01-17' });
      expect(fakeProjectService.projectReload).toHaveBeenCalled();
    });

    it('saves progress dragged on the chart', () => {
      const { fakeRenderer, fakeProjectService } = setup([task]);

      fakeRenderer.handlers!.progressChange('t1', 45);

      expect(fakeProjectService.updateTaskProgress).toHaveBeenCalledWith('p1', 't1', { progressPercent: 45 });
    });

    it('reloads after a rejected edit so the chart snaps back, and shows the server message', () => {
      const { fixture, fakeRenderer, fakeProjectService } = setup([task]);
      fakeProjectService.rescheduleTask.mockReturnValue(throwError(() => ({ error: 'End date cannot precede start date.' })));

      fakeRenderer.handlers!.dateChange('t1', '2026-01-12', '2026-01-11');
      fixture.detectChanges();

      expect(fakeProjectService.projectReload).toHaveBeenCalled();
      expect(fixture.componentInstance['editError']()).toBe('End date cannot precede start date.');
      expect(fixture.componentInstance['error']()).toBeNull();
    });

    it('adds and removes dependencies through the API', () => {
      const { fixture, fakeProjectService } = setup([task]);

      fixture.componentInstance.addDependency('p1', 't1', { predecessorTaskId: 't0', type: 'FinishToStart', lagDays: 0 });
      fixture.componentInstance.removeDependency('p1', 't1', 't0');

      expect(fakeProjectService.addTaskDependency).toHaveBeenCalledWith('p1', 't1', {
        predecessorTaskId: 't0',
        type: 'FinishToStart',
        lagDays: 0
      });
      expect(fakeProjectService.removeTaskDependency).toHaveBeenCalledWith('p1', 't1', 't0');
      expect(fakeProjectService.projectReload).toHaveBeenCalledTimes(2);
    });

    it('falls back to a generic message when the error body is not a string', () => {
      const { fixture, fakeProjectService } = setup([task]);
      fakeProjectService.addTaskDependency.mockReturnValue(throwError(() => ({ error: { title: 'Bad Request' } })));

      fixture.componentInstance.addDependency('p1', 't1', { predecessorTaskId: 't0', type: 'FinishToStart', lagDays: 0 });

      expect(fixture.componentInstance['editError']()).toBe('Could not add dependency.');
    });
  });

  it('orders tasks by start date for both the chart and the list', () => {
    const late = makeTask({ id: 'late', name: 'Launch', startDate: '2026-02-01', endDate: '2026-02-03' });
    const early = makeTask({ id: 'early', name: 'Research', startDate: '2026-01-05', endDate: '2026-01-09' });
    const { fixture, fakeRenderer } = setup([late, early]);

    expect(fakeRenderer.renderedTasks?.map((t) => t.id)).toEqual(['early', 'late']);
    const names = Array.from(fixture.nativeElement.querySelectorAll('.task-name')).map((el) => (el as HTMLElement).textContent?.trim());
    expect(names).toEqual(['Research', 'Launch']);
  });

  it('keeps the new-task form behind a toggle once the project has tasks', () => {
    const { fixture } = setup([makeTask({ id: 't1', startDate: '2026-01-05', endDate: '2026-01-10' })]);
    expect(fixture.nativeElement.querySelector('input[placeholder="Install PLC"]')).toBeNull();

    fixture.componentInstance['showTaskForm'].set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('input[placeholder="Install PLC"]')).not.toBeNull();
  });

  it('renames and deletes a task, reloading the project each time', () => {
    const { fixture, fakeProjectService } = setup([makeTask({ id: 't1', startDate: '2026-01-05', endDate: '2026-01-10' })]);
    const editor = fixture.debugElement.query(By.directive(GanttTaskEditorComponent)).componentInstance as GanttTaskEditorComponent;

    editor.rename.emit('Install PLC');
    editor.delete.emit();

    expect(fakeProjectService.renameTask).toHaveBeenCalledWith('p1', 't1', { name: 'Install PLC' });
    expect(fakeProjectService.deleteTask).toHaveBeenCalledWith('p1', 't1');
    expect(fakeProjectService.projectReload).toHaveBeenCalledTimes(2);
  });

  function openEditor(fixture: ReturnType<typeof setup>['fixture']) {
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent!.includes('Edit project'))!;
    button.click();
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(ProjectEditorComponent)).componentInstance as ProjectEditorComponent;
  }

  it('saves each change of the project and loads it again', () => {
    const { fixture, fakeProjectService } = setup();
    const editor = openEditor(fixture);

    editor.rename.emit({ name: 'Line 4', code: 'L4U' });
    editor.startDateChange.emit('2026-02-01');
    editor.statusChange.emit('hold');
    editor.complete.emit('2026-03-31');

    expect(fakeProjectService.rename).toHaveBeenCalledWith('p1', { name: 'Line 4', code: 'L4U' });
    expect(fakeProjectService.changeStartDate).toHaveBeenCalledWith('p1', { startDate: '2026-02-01' });
    expect(fakeProjectService.changeStatus).toHaveBeenCalledWith('p1', 'hold');
    expect(fakeProjectService.complete).toHaveBeenCalledWith('p1', { endDate: '2026-03-31' });
    expect(fakeProjectService.projectReload).toHaveBeenCalledTimes(4);
  });

  it('shows why a change was refused next to the project, not under the tasks', () => {
    const { fixture, fakeProjectService } = setup();
    fakeProjectService.rename.mockReturnValue(throwError(() => ({ error: "Project code 'WHM' is already registered for this organization." })));
    const editor = openEditor(fixture);

    editor.rename.emit({ name: 'Line 3', code: 'WHM' });
    fixture.detectChanges();

    expect(editor.error()).toContain('already registered');
    expect(fixture.componentInstance['editError']()).toBeNull();
  });

  it('closes the project form when another project is opened', () => {
    const { fixture } = setup();
    openEditor(fixture);
    fixture.componentInstance['projectError'].set('Could not rename project.');

    fixture.componentRef.setInput('projectId', 'p2');
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(ProjectEditorComponent))).toBeNull();
    expect(fixture.componentInstance['projectError']()).toBeNull();
  });

  it('offers deleting to an Admin only, and goes back to the projects afterwards', () => {
    expect(openEditor(setup().fixture).canDelete()).toBe(false);
    TestBed.resetTestingModule();

    const { fixture, fakeProjectService } = setup([], 'Admin');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const editor = openEditor(fixture);
    expect(editor.canDelete()).toBe(true);
    expect(editor.boardCount()).toBe(1);

    editor.delete.emit();

    expect(fakeProjectService.delete).toHaveBeenCalledWith('p1');
    expect(fakeProjectService.projectReload).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });
});
