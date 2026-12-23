import { TestBed } from '@angular/core/testing';
import { ProjectEditorComponent } from './project-editor.component';
import { ProjectDto } from '../../core/api/project.model';
import { makeProject, makeTask } from '../../testing/fake-project-service';

const task = makeTask({ id: 't1', startDate: '2026-01-05', endDate: '2026-01-10' });

describe('ProjectEditorComponent', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 2, 31, 12) }));
  afterEach(() => jest.useRealTimers());

  function setup(overrides: Partial<ProjectDto> = {}, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(ProjectEditorComponent);
    fixture.componentRef.setInput('project', makeProject({ id: 'p1', name: 'Line 3', code: 'L3U', ...overrides }));
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    const events: unknown[] = [];
    const editor = fixture.componentInstance;
    editor.rename.subscribe((change) => events.push(change));
    editor.activate.subscribe(() => events.push('activate'));
    editor.complete.subscribe((date) => events.push(`complete ${date}`));
    editor.reopen.subscribe(() => events.push('reopen'));
    editor.delete.subscribe(() => events.push('delete'));
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const button = (text: string) => Array.from(element.querySelectorAll('button')).find((b) => b.textContent!.trim() === text);
    const type = (selector: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, element, events, button, type };
  }

  it('saves a new name or code, trimmed and in the upper case the server keeps', () => {
    const { events, button, type } = setup();
    expect(button('Save')!.disabled).toBe(true);

    type('input[maxlength="20"]', ' l3u ');
    expect(button('Save')!.disabled).toBe(true);
    type('input[maxlength="200"]', '  ');
    expect(button('Save')!.disabled).toBe(true);

    type('input[maxlength="200"]', ' Line 4 ');
    type('input[maxlength="20"]', 'l4u');
    button('Save')!.click();

    expect(events).toEqual([{ name: 'Line 4', code: 'L4U' }]);
  });

  it('keeps a name being typed when the project is loaded again', () => {
    const { fixture, element, type } = setup();
    type('input[maxlength="200"]', 'Line 4');

    fixture.componentRef.setInput('project', makeProject({ id: 'p1', name: 'Line 3', code: 'NEW', status: 'Active' }));
    fixture.detectChanges();

    expect(element.querySelector<HTMLInputElement>('input[maxlength="200"]')!.value).toBe('Line 4');
    expect(element.querySelector<HTMLInputElement>('input[maxlength="20"]')!.value).toBe('NEW');
  });

  it('offers the one step that follows from the status', () => {
    const planned = setup({ status: 'Planned' });
    expect(planned.button('Complete project')).toBeUndefined();
    planned.button('Start project')!.click();
    expect(planned.events).toEqual(['activate']);

    const completed = setup({ status: 'Completed', endDate: '2026-03-20' });
    expect(completed.element.textContent).toMatch(/Completed on .*2026/);
    completed.button('Reopen project')!.click();
    expect(completed.events).toEqual(['reopen']);
  });

  it('completes on today unless another day is picked, never before the start', () => {
    const { events, button, type } = setup({ status: 'Active' });
    button('Complete project')!.click();
    type('input[type=date]', '2026-03-20');
    button('Complete project')!.click();
    type('input[type=date]', '2025-12-31');
    expect(button('Complete project')!.disabled).toBe(true);
    type('input[type=date]', '');
    expect(button('Complete project')!.disabled).toBe(true);
    expect(events).toEqual(['complete 2026-03-31', 'complete 2026-03-20']);

    const future = setup({ status: 'Active', startDate: '2026-06-01' });
    expect(future.element.querySelector<HTMLInputElement>('input[type=date]')!.value).toBe('2026-06-01');
  });

  it('lets only an Admin delete, and says what goes and what stays', () => {
    expect(setup().button('Delete')).toBeUndefined();

    const { fixture, element, events, button } = setup({ tasks: [task, { ...task, id: 't2' }] }, { canDelete: true, boardCount: 1 });
    button('Delete')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[role=alert]')!.textContent).toBe('Delete this project and its 2 tasks? Its board stays, on its own.');

    fixture.componentRef.setInput('boardCount', 3);
    fixture.componentRef.setInput('project', makeProject({ id: 'p1' }));
    fixture.detectChanges();
    expect(element.querySelector('[role=alert]')!.textContent).toBe('Delete this project? Its 3 boards stay, on their own.');

    button('Delete')!.click();
    expect(events).toEqual(['delete']);
  });
});
