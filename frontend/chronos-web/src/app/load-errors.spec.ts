import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { LeaveRequestListComponent } from './features/leave/leave-request-list.component';
import { GroupLeavePageComponent } from './features/leave/group-leave-page.component';
import { ProjectsPageComponent } from './features/projects/projects-page.component';
import { ProjectLoadPageComponent } from './features/projects/project-load-page.component';
import { ProjectPickerComponent } from './features/projects/project-picker.component';
import { ProjectGanttPageComponent } from './features/gantt/project-gantt-page.component';
import { KanbanBoardsPageComponent } from './features/kanban/kanban-boards-page.component';
import { KanbanBoardComponent } from './features/kanban/kanban-board.component';
import { AvailabilityCalendarPageComponent } from './features/availability/availability-calendar-page.component';
import { DepartmentManagementPageComponent } from './features/departments/department-management-page.component';
import { InvitationsPageComponent } from './features/invitations/invitations-page.component';
import { RegisterOrganizationComponent } from './features/organizations/register-organization.component';

// Deliberately not faked at the service level like the page specs: the fakes' plain signals never
// throw, whereas the real httpResource's value() does once the request has failed.
describe('failed loads (real httpResource)', () => {
  async function failEverything<T>(component: Type<T>, inputs: Record<string, unknown>): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .match(() => true)
      .forEach((request) => request.flush('boom', { status: 500, statusText: 'Server Error' }));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
  });

  it.each<[string, Type<unknown>, Record<string, unknown>, string]>([
    ['leave list', LeaveRequestListComponent, {}, 'Could not load leave requests.'],
    ['group leave page', GroupLeavePageComponent, {}, "Could not load the group's leave."],
    ['projects page', ProjectsPageComponent, {}, 'Could not load projects.'],
    ['project load page', ProjectLoadPageComponent, {}, 'Could not load projects.'],
    ['project picker', ProjectPickerComponent, {}, 'Could not load projects.'],
    ['Gantt page', ProjectGanttPageComponent, { projectId: 'p1' }, 'Could not load project.'],
    ['boards page', KanbanBoardsPageComponent, {}, 'Could not load boards.'],
    ['board', KanbanBoardComponent, { boardId: 'b1' }, 'Could not load board.'],
    ['availability page', AvailabilityCalendarPageComponent, {}, 'Could not load availability.'],
    ['departments page', DepartmentManagementPageComponent, {}, 'Could not load departments.'],
    ['invitations page', InvitationsPageComponent, {}, 'Could not load invitations.']
  ])('%s shows its error message', async (_name, component, inputs, message) => {
    const fixture = await failEverything(component, inputs);

    expect(fixture.nativeElement.textContent).toContain(message);
    expect(fixture.nativeElement.textContent).not.toMatch(/No \w+( \w+)? yet|No open|Nobody is/); // a failure isn't an empty list
  });

  it('register organization still shows its form: the server decides whether it is open', async () => {
    const fixture = await failEverything(RegisterOrganizationComponent, {});

    expect(fixture.nativeElement.querySelector('button[type=submit]').textContent).toContain('Create organization');
  });
});
