import { DemoApi } from './demo-api';
import { CreatedInvitationDto, InvitationDto } from '../core/api/invitation.model';
import { DemoState, createDemoState } from './demo-data';
import { LeaveRequestDto, OrganizationLeaveDto } from '../core/api/leave.model';
import { ProjectDto } from '../core/api/project.model';
import { BoardDetailDto } from '../core/api/board.model';
import { ResourceAvailabilityDto } from '../core/api/resource-availability.model';

describe('demo', () => {
  let state: DemoState;
  let api: DemoApi;

  beforeEach(() => {
    state = createDemoState('2026-12-23');
    api = new DemoApi(state);
  });

  function call<T = unknown>(as: string, method: string, url: string, body: unknown = null): { status: number; body: T } {
    const { pathname, searchParams } = new URL(url, 'http://demo');
    return api.handle({ method, path: pathname, params: searchParams, body, token: `demo-${as}` }) as { status: number; body: T };
  }

  it('starts from data that refers only to itself, around the current week', () => {
    const userIds = state.users.map((user) => user.id);
    const departmentIds = state.departments.map((department) => department.id);
    const tasks = state.projects.flatMap((project) => project.tasks);
    const cards = state.boards.flatMap((board) => board.columns.flatMap((column) => column.cards.map((card) => ({ board, card }))));

    expect(state.users.every((user) => departmentIds.includes(user.departmentId!))).toBe(true);
    expect(state.leaveRequests.every((request) => userIds.includes(request.requesterId) && request.startDate <= request.endDate)).toBe(true);
    for (const project of state.projects) {
      const ids = project.tasks.map((task) => task.id);
      expect(project.tasks.filter((task) => task.startDate > task.endDate)).toEqual([]);
      expect(project.tasks.flatMap((task) => task.dependencies).filter((id) => !ids.includes(id))).toEqual([]);
      expect(project.startDate <= project.tasks.map((task) => task.startDate).sort()[0]).toBe(true);
    }
    for (const { board, card } of cards) {
      if (card.assignedUserId) expect(userIds).toContain(card.assignedUserId);
      if (card.ganttTaskId) expect(tasks.find((task) => task.id === card.ganttTaskId)?.projectId).toBe(board.projectId);
    }
    expect(tasks.some((task) => task.startDate <= '2026-12-23' && task.endDate >= '2026-12-23')).toBe(true);
  });

  it('needs a known person', () => {
    expect(call('nobody', 'GET', '/api/projects').status).toBe(401);
    expect(api.handle({ method: 'POST', path: '/api/auth/login', params: new URLSearchParams(), body: { email: 'x@example.com' }, token: null }).status).toBe(401);
    expect(api.handle({ method: 'POST', path: '/api/auth/login', params: new URLSearchParams(), body: { email: 'Ben@example.com' }, token: null }).body)
      .toMatchObject({ userId: 'ben', role: 'Approver', token: 'demo-ben' });
  });

  it("shows a group Admin every company's leave for a month, and nobody else", () => {
    const december = '/api/leave-requests/group?from=2026-12-01&to=2026-12-31';
    const { body } = call<OrganizationLeaveDto[]>('ada', 'GET', december);

    expect(body.map((company) => company.organizationName)).toEqual(['Alder Machines', 'Birch Logistics', 'Cedar Services']);
    expect(body.every((company) => company.leave.length > 0)).toBe(true);
    expect(body.flatMap((company) => company.leave).every((leave) => ['Pending', 'Approved'].includes(leave.status))).toBe(true);
    expect(body.flatMap((company) => company.leave).every((leave) => leave.startDate <= '2026-12-31' && leave.endDate >= '2026-12-01')).toBe(true);
    expect(call('ben', 'GET', december).status).toBe(403);
  });

  it('shows and reviews leave by role, like the API', () => {
    const requesters = (as: string) => new Set(call<LeaveRequestDto[]>(as, 'GET', '/api/leave-requests').body.map((r) => r.requesterId));
    const pending = state.leaveRequests.find((r) => r.requesterId === 'cleo' && r.status === 'Pending')!;

    expect([...requesters('cleo')]).toEqual(['cleo']);
    expect(requesters('ben').size).toBeGreaterThan(3);
    expect(call('cleo', 'POST', `/api/leave-requests/${pending.id}/approve`).status).toBe(403);
    expect(call('dario', 'POST', `/api/leave-requests/${pending.id}/cancel`)).toEqual({ status: 400, body: 'Only the requester or an admin can cancel this request.' });
    expect(call('ben', 'POST', `/api/leave-requests/${pending.id}/approve`).status).toBe(204);
    expect(call('ben', 'POST', `/api/leave-requests/${pending.id}/reject`, { reason: 'x' })).toEqual({
      status: 400,
      body: 'Only a Pending request can be rejected. Current status: Approved.'
    });
  });

  it('lets only an Admin invite, once per person', () => {
    const emails = () => call<InvitationDto[]>('ada', 'GET', '/api/invitations').body.map((invitation) => invitation.email);

    expect(call('ben', 'GET', '/api/invitations').status).toBe(403);
    expect(call('ben', 'POST', '/api/invitations', { email: 'jon@example.com', role: 'Admin' }).status).toBe(403);
    expect(call('ada', 'POST', '/api/invitations', { email: 'Cleo@example.com', role: 'Employee' })).toEqual({
      status: 400,
      body: "'cleo@example.com' already belongs to your organization."
    });
    const { body } = call<CreatedInvitationDto>('ada', 'POST', '/api/invitations', { email: 'Iris@example.com', role: 'Approver' });
    expect(body.token).toBeTruthy();
    expect(emails()).toEqual(['iris@example.com']);
    expect(call('ada', 'DELETE', `/api/invitations/${body.id}`).status).toBe(204);
    expect(emails()).toEqual([]);
  });

  it('has no password to change, and says so', () => {
    expect(call(state.users[0].id, 'POST', '/api/auth/change-password', {})).toEqual({
      status: 400,
      body: expect.stringContaining('no passwords')
    });
  });

  it('keeps dependencies free of cycles', () => {
    expect(call('ada', 'POST', '/api/projects/prj-l3u/tasks/l3u-survey/dependencies', { predecessorTaskId: 'l3u-plc' })).toEqual({
      status: 400,
      body: 'Dependency would create a cycle.'
    });
    expect(call('ada', 'POST', '/api/projects/prj-l3u/tasks/l3u-handover/dependencies', { predecessorTaskId: 'l3u-plc' }).status).toBe(201);
    expect(call('ada', 'DELETE', '/api/projects/prj-l3u/tasks/l3u-handover/dependencies/l3u-plc').status).toBe(204);
  });

  it('moves a card and answers with copies, not its own state', () => {
    const before = call<BoardDetailDto>('ada', 'GET', '/api/boards/brd-whm').body;
    const [todo, , done] = before.columns;

    expect(call('ada', 'PATCH', `/api/boards/brd-whm/columns/${todo.id}/cards/${todo.cards[0].id}/column`, { targetColumnId: done.id }).status).toBe(204);

    const after = call<BoardDetailDto>('ada', 'GET', '/api/boards/brd-whm').body;
    expect(after.columns[2].cards.map((card) => card.id)).toEqual([todo.cards[0].id]);
    expect(before.columns[2].cards).toEqual([]);
  });

  it('creates projects and tasks, once per code', () => {
    const id = call<string>('cleo', 'POST', '/api/projects', { name: 'Paint shop', code: 'pnt', startDate: '2027-01-04' }).body;
    call('cleo', 'POST', `/api/projects/${id}/tasks`, { name: 'Prime', startDate: '2027-01-04', endDate: '2027-01-08' });

    expect(call<ProjectDto>('cleo', 'GET', `/api/projects/${id}`).body).toMatchObject({ code: 'PNT', tasks: [{ name: 'Prime', progressPercent: 0 }] });
    expect(call('cleo', 'POST', '/api/projects', { name: 'Again', code: ' PNT ', startDate: '2027-01-04' }).status).toBe(400);
    expect(call('cleo', 'POST', '/api/departments', { name: 'Paint', code: 'PNT' }).status).toBe(403);
  });

  it('filters availability by department, including what is under it, and by project', () => {
    const rows = (query: string) =>
      call<ResourceAvailabilityDto[]>('cleo', 'GET', `/api/resources/availability?from=2026-12-01&to=2026-12-31${query}`).body;

    expect(rows('')).toHaveLength(8);
    expect(rows('&departmentId=dep-eng').map((row) => row.userId)).toEqual(['ada', 'cleo', 'dario', 'elin', 'farid']);
    expect(rows('&projectId=prj-whm').flatMap((row) => row.assignedTasks).every((task) => task.projectId === 'prj-whm')).toBe(true);
    expect(rows('').flatMap((row) => row.approvedLeave).length).toBeGreaterThan(2);
  });
});
