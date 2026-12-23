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

  it('puts a moved card above another, like the API', () => {
    const titles = () => call<BoardDetailDto>('ada', 'GET', '/api/boards/brd-l3u').body.columns.map((column) => column.cards.map((card) => card.id));
    const [todo, doing] = call<BoardDetailDto>('ada', 'GET', '/api/boards/brd-l3u').body.columns;
    const [a, b, c] = todo.cards.map((card) => card.id);
    const [d, e] = doing.cards.map((card) => card.id);
    const move = (card: string, targetColumnId: string, beforeCardId: string | null) =>
      call('ada', 'PATCH', `/api/boards/brd-l3u/columns/${todo.id}/cards/${card}/column`, { targetColumnId, beforeCardId });

    move(c, todo.id, a);
    expect(titles()[0]).toEqual([c, a, b]);
    move(c, todo.id, null);
    expect(titles()[0]).toEqual([a, b, c]);
    move(a, doing.id, e);
    expect(titles().slice(0, 2)).toEqual([[b, c], [d, a, e]]);

    expect(move(b, todo.id, a)).toEqual({ status: 400, body: `Card '${a}' was not found.` });
    expect(move(b, todo.id, b).status).toBe(400);
    expect(titles()[0]).toEqual([b, c]);
  });

  it('renames and deletes like the API: a column when it is empty, a task without leaving references', () => {
    const board = () => call<BoardDetailDto>('ada', 'GET', '/api/boards/brd-l3u').body;
    const cards = () => board().columns.flatMap((column) => column.cards);
    const tasks = () => call<ProjectDto>('ada', 'GET', '/api/projects/prj-l3u').body.tasks;
    const column = board().columns.find((c) => c.cards.length > 0)!;
    const columnUrl = `/api/boards/brd-l3u/columns/${column.id}`;

    expect(call('ada', 'PATCH', '/api/boards/brd-l3u/name', { name: ' Line 3 ' }).status).toBe(204);
    expect(call('ada', 'PATCH', `${columnUrl}/name`, { name: ' ' })).toEqual({ status: 400, body: "'Name' must not be empty." });
    expect(call('ada', 'PATCH', `${columnUrl}/cards/${column.cards[0].id}/title`, { title: 'Renamed' }).status).toBe(204);
    expect(board().name).toBe('Line 3');
    expect(cards().filter((card) => card.title === 'Renamed')).toHaveLength(1);

    expect(call('ada', 'DELETE', columnUrl)).toEqual({ status: 400, body: `Column '${column.name}' still has cards. Move or delete them first.` });
    column.cards.forEach((card) => expect(call('ada', 'DELETE', `${columnUrl}/cards/${card.id}`).status).toBe(204));
    expect(call('ada', 'DELETE', columnUrl).status).toBe(204);
    expect(board().columns.map((c) => c.id)).not.toContain(column.id);

    const linked = cards().find((card) => card.ganttTaskId)!;
    const taskId = linked.ganttTaskId!;
    expect(call('ada', 'PATCH', `/api/projects/prj-l3u/tasks/${taskId}/name`, { name: 'New name' }).status).toBe(204);
    expect(tasks().find((task) => task.id === taskId)!.name).toBe('New name');
    expect(call('ada', 'DELETE', `/api/projects/prj-l3u/tasks/${taskId}`).status).toBe(204);
    expect(tasks().some((task) => task.id === taskId || task.dependencies.includes(taskId))).toBe(false);
    expect(cards().find((card) => card.id === linked.id)!.ganttTaskId).toBeNull();

    expect(call('ada', 'DELETE', '/api/boards/brd-l3u').status).toBe(204);
    expect(call('ada', 'GET', '/api/boards/brd-l3u')).toEqual({ status: 400, body: "Board 'brd-l3u' was not found." });
  });

  it('creates projects and tasks, once per code', () => {
    const id = call<string>('cleo', 'POST', '/api/projects', { name: 'Paint shop', code: 'pnt', startDate: '2027-01-04' }).body;
    call('cleo', 'POST', `/api/projects/${id}/tasks`, { name: 'Prime', startDate: '2027-01-04', endDate: '2027-01-08' });

    expect(call<ProjectDto>('cleo', 'GET', `/api/projects/${id}`).body).toMatchObject({ code: 'PNT', tasks: [{ name: 'Prime', progressPercent: 0 }] });
    expect(call('cleo', 'POST', '/api/projects', { name: 'Again', code: ' PNT ', startDate: '2027-01-04' }).status).toBe(400);
    expect(call('cleo', 'POST', '/api/departments', { name: 'Paint', code: 'PNT' }).status).toBe(403);
  });

  it('renames, closes and deletes a project like the API, deleting for an Admin only', () => {
    const url = '/api/projects/prj-whm';
    const project = () => call<ProjectDto>('cleo', 'GET', url).body;
    const board = () => call<BoardDetailDto>('cleo', 'GET', '/api/boards/brd-whm').body;

    expect(call('cleo', 'PATCH', `${url}/name`, { name: 'Move', code: 'l3u' })).toEqual({
      status: 400,
      body: "Project code 'L3U' is already registered for this organization."
    });
    expect(call('cleo', 'PATCH', `${url}/name`, { name: ' Move ', code: 'mov' }).status).toBe(204);
    expect(project()).toMatchObject({ name: 'Move', code: 'MOV', status: 'Planned' });

    expect(call('cleo', 'POST', `${url}/complete`, { endDate: '2027-06-30' }).body).toBe('Only an Active project can be completed. Current status: Planned.');
    expect(call('cleo', 'POST', `${url}/activate`).status).toBe(204);
    expect(call('cleo', 'POST', `${url}/complete`, { endDate: '2020-01-01' }).body).toBe(
      `The project starts on ${project().startDate}, so it cannot end on 2020-01-01.`
    );
    expect(call('cleo', 'POST', `${url}/complete`, { endDate: '2027-06-30' }).status).toBe(204);
    expect(project()).toMatchObject({ status: 'Completed', endDate: '2027-06-30' });
    expect(call('cleo', 'POST', `${url}/reopen`).status).toBe(204);
    expect(project()).toMatchObject({ status: 'Active', endDate: null });

    expect(call('ben', 'DELETE', url).status).toBe(403);
    expect(board().projectId).toBe('prj-whm');
    const cards = board().columns.flatMap((column) => column.cards).length;
    expect(call('ada', 'DELETE', url).status).toBe(204);
    expect(call('ada', 'GET', url).body).toBe("Project 'prj-whm' was not found.");
    expect(board().projectId).toBeNull();
    expect(board().columns.flatMap((column) => column.cards)).toHaveLength(cards);
    expect(board().columns.flatMap((column) => column.cards).filter((card) => card.ganttTaskId)).toEqual([]);
  });

  it('puts a project on hold, cancels it and changes its start like the API', () => {
    const url = '/api/projects/prj-whm';
    const project = () => call<ProjectDto>('cleo', 'GET', url).body;
    const change = (action: string) => call('cleo', 'POST', `${url}/${action}`);
    const startOn = (startDate: string) => call('cleo', 'PATCH', `${url}/start-date`, { startDate });

    expect(change('hold').body).toBe('Only an Active project can be put on hold. Current status: Planned.');
    const seen = ['activate', 'hold', 'reopen', 'cancel'].map((action) => [change(action).status, project().status]);
    expect(seen).toEqual([[204, 'Active'], [204, 'OnHold'], [204, 'Active'], [204, 'Cancelled']]);
    expect(change('cancel').body).toBe('Only a Planned, Active or OnHold project can be cancelled. Current status: Cancelled.');
    expect(change('reopen').status).toBe(204);
    expect(change('reopen').body).toBe('Only an OnHold, Completed or Cancelled project can be reopened. Current status: Active.');

    const tasks = project().tasks;
    expect(startOn('2026-01-05').status).toBe(204);
    expect(project()).toMatchObject({ startDate: '2026-01-05', tasks });
    call('cleo', 'POST', `${url}/complete`, { endDate: '2027-06-30' });
    expect(startOn('2027-07-01')).toEqual({ status: 400, body: 'The project ended on 2027-06-30, so it cannot start on 2027-07-01.' });
    expect(startOn('').status).toBe(400);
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
