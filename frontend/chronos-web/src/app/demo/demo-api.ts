import { BoardDetailDto, KanbanCardDto, KanbanColumnDto } from '../core/api/board.model';
import { CreatedInvitationDto, InvitationDto } from '../core/api/invitation.model';
import { GroupLeaveDto, LeaveRequestDto, OrganizationLeaveDto } from '../core/api/leave.model';
import { GanttTaskDto, ProjectDto, ProjectStatus } from '../core/api/project.model';
import { ResourceAvailabilityDto } from '../core/api/resource-availability.model';
import { LoginResult } from '../core/auth/auth.model';
import { OrganizationRegistrationDto } from '../core/organizations/organization.model';
import { DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME, DemoState, DemoUser } from './demo-data';

export interface DemoRequest {
  method: string;
  path: string;
  params: URLSearchParams;
  body: unknown;
  token: string | null;
}

export interface DemoResponse {
  status: number;
  body: unknown;
}

export const NOT_IN_DEMO =
  'Not available in the demo, where everyone works for the same invented company. Pick a person in the demo box to sign in as them.';

const INVITATION_MS = 7 * 24 * 60 * 60 * 1000;
// The demo's token never has to be renewed.
const SESSION_MS = 365 * 24 * 60 * 60 * 1000;
const TOKEN_PREFIX = 'demo-';

type Body = Record<string, unknown>;
type Handler = (caller: DemoUser, ids: string[], request: DemoRequest) => DemoResponse;

const ok = (body: unknown): DemoResponse => ({ status: 200, body });
const created = (id: string): DemoResponse => ({ status: 201, body: id });
const noContent = (): DemoResponse => ({ status: 204, body: null });
const forbidden = (): DemoResponse => ({ status: 403, body: null });

// Thrown by the lookups below and turned into the API's 400 + plain string body.
class Rejected extends Error {}

const STATUS_CHANGES: Record<string, [from: ProjectStatus[], to: ProjectStatus, rule: string]> = {
  activate: [['Planned'], 'Active', 'Only a Planned project can be activated.'],
  hold: [['Active'], 'OnHold', 'Only an Active project can be put on hold.'],
  complete: [['Active'], 'Completed', 'Only an Active project can be completed.'],
  cancel: [['Planned', 'Active', 'OnHold'], 'Cancelled', 'Only a Planned, Active or OnHold project can be cancelled.'],
  reopen: [['OnHold', 'Completed', 'Cancelled'], 'Active', 'Only an OnHold, Completed or Cancelled project can be reopened.']
};

function found<T>(item: T | undefined, what: string, id: unknown): T {
  if (item === undefined) throw new Rejected(`${what} '${id}' was not found.`);
  return item;
}

function text(body: Body, field: string, label: string): string {
  const value = String(body[field] ?? '').trim();
  if (!value) throw new Rejected(`'${label}' must not be empty.`);
  return value;
}

const overlaps = (item: { startDate: string; endDate: string }, from: string, to: string) =>
  item.startDate <= to && item.endDate >= from;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

// The API of the public demo, in the browser: the endpoints the app calls, with the server's own
// scoping rules, invariants and messages (the handlers under src/Chronos.Application are the
// reference). Everything lives in memory, so a reload starts over.
export class DemoApi {
  private nextId = 1;

  constructor(private readonly state: DemoState) {}

  private readonly routes: [method: string, pattern: RegExp, handler: Handler][] = [
    ['POST', /^\/api\/auth\/change-password$/, () => {
      throw new Rejected('The demo has no passwords, so there is none to change.');
    }],

    ['GET', /^\/api\/users\/directory$/, () =>
      ok(this.state.users.map(({ id, displayName, departmentId }) => ({ id, displayName, departmentId })))],

    ['GET', /^\/api\/invitations$/, (caller) =>
      caller.role === 'Admin' ? ok([...this.state.invitations].sort((a, b) => a.email.localeCompare(b.email))) : forbidden()],
    ['POST', /^\/api\/invitations$/, (caller, _ids, { body }) => this.invite(caller, body as Body)],
    ['DELETE', /^\/api\/invitations\/([^/]+)$/, (caller, [id]) => {
      if (caller.role !== 'Admin') return forbidden();
      const invitation = found(this.state.invitations.find((candidate) => candidate.id === id), 'Invitation', id);
      this.state.invitations = this.state.invitations.filter((other) => other !== invitation);
      return noContent();
    }],

    ['GET', /^\/api\/departments$/, () => ok([...this.state.departments].sort(byName))],
    ['POST', /^\/api\/departments$/, (caller, _ids, { body }) => this.createDepartment(caller, body as Body)],

    ['GET', /^\/api\/projects$/, () => ok([...this.state.projects].sort(byName))],
    ['POST', /^\/api\/projects$/, (_caller, _ids, { body }) => this.createProject(body as Body)],
    ['GET', /^\/api\/projects\/([^/]+)$/, (_caller, [id]) => ok(this.project(id))],
    ['PATCH', /^\/api\/projects\/([^/]+)\/name$/, (_caller, [id], { body }) => this.renameProject(this.project(id), body as Body)],
    ['PATCH', /^\/api\/projects\/([^/]+)\/start-date$/, (_caller, [id], { body }) =>
      this.changeStartDate(this.project(id), text(body as Body, 'startDate', 'Start Date'))],
    ['POST', /^\/api\/projects\/([^/]+)\/(activate|hold|complete|cancel|reopen)$/, (_caller, [id, action], { body }) =>
      this.setProjectStatus(this.project(id), action, body as Body | null)],
    ['DELETE', /^\/api\/projects\/([^/]+)$/, (caller, [id]) => (caller.role === 'Admin' ? this.deleteProject(this.project(id)) : forbidden())],
    ['POST', /^\/api\/projects\/([^/]+)\/tasks$/, (_caller, [id], { body }) => this.createTask(this.project(id), body as Body)],
    ['PATCH', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)\/(name|assignee|schedule|progress)$/, (_caller, [id, taskId, field], { body }) =>
      this.updateTask(this.task(this.project(id), taskId), field, body as Body)],
    ['DELETE', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)$/, (_caller, [id, taskId]) => this.deleteTask(this.project(id), taskId)],
    ['POST', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)\/dependencies$/, (_caller, [id, taskId], { body }) =>
      this.addDependency(this.project(id), taskId, String((body as Body)['predecessorTaskId']))],
    ['DELETE', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)\/dependencies\/([^/]+)$/, (_caller, [id, taskId, predecessorId]) => {
      const task = this.task(this.project(id), taskId);
      if (!task.dependencies.includes(predecessorId)) throw new Rejected(`Task does not depend on '${predecessorId}'.`);
      task.dependencies = task.dependencies.filter((dependency) => dependency !== predecessorId);
      return noContent();
    }],

    ['GET', /^\/api\/boards$/, () =>
      ok([...this.state.boards].sort(byName).map(({ id, organizationId, name, projectId }) => ({ id, organizationId, name, projectId })))],
    ['POST', /^\/api\/boards$/, (_caller, _ids, { body }) => this.createBoard(body as Body)],
    ['GET', /^\/api\/boards\/([^/]+)$/, (_caller, [id]) => ok(this.board(id))],
    ['PATCH', /^\/api\/boards\/([^/]+)\/name$/, (_caller, [id], { body }) => {
      this.board(id).name = text(body as Body, 'name', 'Name');
      return noContent();
    }],
    ['DELETE', /^\/api\/boards\/([^/]+)$/, (_caller, [id]) => {
      const board = this.board(id);
      this.state.boards = this.state.boards.filter((other) => other !== board);
      return noContent();
    }],
    ['POST', /^\/api\/boards\/([^/]+)\/columns$/, (_caller, [id], { body }) => {
      const board = this.board(id);
      const column = this.newColumn(board.id, text(body as Body, 'name', 'Name'), Number((body as Body)['order']));
      board.columns.push(column);
      return created(column.id);
    }],
    ['PATCH', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/name$/, (_caller, [id, columnId], { body }) => {
      this.column(this.board(id), columnId).name = text(body as Body, 'name', 'Name');
      return noContent();
    }],
    ['DELETE', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)$/, (_caller, [id, columnId]) => {
      const board = this.board(id);
      const column = this.column(board, columnId);
      if (column.cards.length > 0) throw new Rejected(`Column '${column.name}' still has cards. Move or delete them first.`);
      board.columns = board.columns.filter((other) => other !== column);
      return noContent();
    }],
    ['POST', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/cards$/, (_caller, [id, columnId], { body }) => {
      const column = this.column(this.board(id), columnId);
      const card: KanbanCardDto = {
        id: this.newId('card'),
        columnId,
        title: text(body as Body, 'title', 'Title'),
        assignedUserId: null,
        ganttTaskId: ((body as Body)['ganttTaskId'] as string | null) ?? null
      };
      column.cards.push(card);
      return created(card.id);
    }],
    ['PATCH', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/cards\/([^/]+)\/title$/, (_caller, [id, columnId, cardId], { body }) => {
      this.card(this.column(this.board(id), columnId), cardId).title = text(body as Body, 'title', 'Title');
      return noContent();
    }],
    ['DELETE', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/cards\/([^/]+)$/, (_caller, [id, columnId, cardId]) => {
      const column = this.column(this.board(id), columnId);
      const card = this.card(column, cardId);
      column.cards = column.cards.filter((other) => other !== card);
      return noContent();
    }],
    ['PATCH', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/cards\/([^/]+)\/assignee$/, (_caller, [id, columnId, cardId], { body }) => {
      this.card(this.column(this.board(id), columnId), cardId).assignedUserId = this.assignee(body as Body);
      return noContent();
    }],
    ['PATCH', /^\/api\/boards\/([^/]+)\/columns\/([^/]+)\/cards\/([^/]+)\/column$/, (_caller, [id, columnId, cardId], { body }) => {
      const board = this.board(id);
      const from = this.column(board, columnId);
      const card = this.card(from, cardId);
      const to = this.column(board, String((body as Body)['targetColumnId']));
      const before = (body as Body)['beforeCardId'] ?? null;
      const cards = to.cards.filter((other) => other !== card);
      const index = before === null ? cards.length : cards.indexOf(found(cards.find((other) => other.id === before), 'Card', before));
      from.cards = from.cards.filter((other) => other !== card);
      to.cards = [...cards.slice(0, index), { ...card, columnId: to.id }, ...cards.slice(index)];
      return noContent();
    }],

    ['GET', /^\/api\/leave-requests$/, (caller) =>
      ok(
        this.state.leaveRequests
          .filter((request) => this.canReview(caller) || request.requesterId === caller.id)
          .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.id.localeCompare(b.id))
      )],
    ['GET', /^\/api\/leave-requests\/group$/, (caller, _ids, { params }) => (caller.isGroupAdmin ? this.groupLeave(params) : forbidden())],
    ['POST', /^\/api\/leave-requests$/, (caller, _ids, { body }) => this.createLeaveRequest(caller, body as unknown as LeaveRequestDto)],
    ['POST', /^\/api\/leave-requests\/([^/]+)\/(approve|reject|cancel)$/, (caller, [id, action], { body }) =>
      this.reviewLeaveRequest(caller, id, action, body as Body)],

    ['GET', /^\/api\/resources\/availability$/, (_caller, _ids, { params }) => this.availability(params)]
  ];

  handle(request: DemoRequest): DemoResponse {
    if (request.path === '/api/organizations/registration') return ok({ open: true } satisfies OrganizationRegistrationDto);
    if (request.path === '/api/auth/logout') return noContent();
    if (request.path === '/api/auth/login') return this.login(String((request.body as Body)['email']));
    if (['/api/auth/invitation', '/api/auth/register', '/api/organizations'].includes(request.path)) return { status: 400, body: NOT_IN_DEMO };

    const caller = this.userForToken(request.token);
    if (!caller) return { status: 401, body: null };

    for (const [method, pattern, handler] of this.routes) {
      const match = method === request.method ? pattern.exec(request.path) : null;
      if (!match) continue;
      try {
        const { status, body } = handler(caller, match.slice(1).map(decodeURIComponent), request);
        // Through JSON like a real response, so the app can't reach into the demo's state (or see
        // it change under a value it has already rendered).
        return { status, body: JSON.parse(JSON.stringify(body)) };
      } catch (error) {
        if (error instanceof Rejected) return { status: 400, body: error.message };
        throw error;
      }
    }

    console.error(`The demo has no answer for ${request.method} ${request.path}`);
    return { status: 404, body: null };
  }

  userForToken(token: string | null): DemoUser | undefined {
    return this.state.users.find((user) => token === TOKEN_PREFIX + user.id);
  }

  private login(email: string): DemoResponse {
    const user = this.state.users.find((candidate) => candidate.email === email.trim().toLowerCase());
    if (!user) return { status: 401, body: null };
    const result: LoginResult = {
      userId: user.id,
      organizationId: DEMO_ORGANIZATION_ID,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      isGroupAdmin: user.isGroupAdmin,
      token: TOKEN_PREFIX + user.id,
      expiresAtUtc: new Date(Date.now() + SESSION_MS).toISOString()
    };
    return ok(result);
  }

  private invite(caller: DemoUser, body: Body): DemoResponse {
    if (caller.role !== 'Admin') return forbidden();
    const email = text(body, 'email', 'Email').toLowerCase();
    if (!/^[^@]+@[^@]+$/.test(email)) throw new Rejected("'Email' is not a valid email address.");
    if (this.state.users.some((user) => user.email === email)) throw new Rejected(`'${email}' already belongs to your organization.`);
    const invitation: InvitationDto = {
      id: this.newId('invitation'),
      email,
      role: body['role'] as InvitationDto['role'],
      expiresAtUtc: new Date(Date.now() + INVITATION_MS).toISOString()
    };
    this.state.invitations = [...this.state.invitations.filter((other) => other.email !== email), invitation];
    const answer: CreatedInvitationDto = { id: invitation.id, token: `demo-${invitation.id}`, expiresAtUtc: invitation.expiresAtUtc };
    return { status: 201, body: answer };
  }

  private createDepartment(caller: DemoUser, body: Body): DemoResponse {
    if (caller.role !== 'Admin') return forbidden();
    const name = text(body, 'name', 'Name');
    const code = text(body, 'code', 'Code').toUpperCase();
    if (this.state.departments.some((department) => department.code === code))
      throw new Rejected(`Department code '${code}' is already registered for this organization.`);
    const id = this.newId('department');
    this.state.departments.push({
      id,
      organizationId: DEMO_ORGANIZATION_ID,
      name,
      code,
      parentDepartmentId: (body['parentDepartmentId'] as string | null) ?? null
    });
    return created(id);
  }

  private createProject(body: Body): DemoResponse {
    const name = text(body, 'name', 'Name');
    const code = text(body, 'code', 'Code').toUpperCase();
    if (this.state.projects.some((project) => project.code === code))
      throw new Rejected(`Project code '${code}' is already registered for this organization.`);
    const id = this.newId('project');
    this.state.projects.push({ id, name, code, status: 'Planned', startDate: String(body['startDate']), endDate: null, tasks: [] });
    return created(id);
  }

  private renameProject(project: ProjectDto, body: Body): DemoResponse {
    const name = text(body, 'name', 'Name');
    const code = text(body, 'code', 'Code').toUpperCase();
    if (this.state.projects.some((other) => other !== project && other.code === code))
      throw new Rejected(`Project code '${code}' is already registered for this organization.`);
    Object.assign(project, { name, code });
    return noContent();
  }

  private changeStartDate(project: ProjectDto, startDate: string): DemoResponse {
    if (project.endDate && startDate > project.endDate)
      throw new Rejected(`The project ended on ${project.endDate}, so it cannot start on ${startDate}.`);
    project.startDate = startDate;
    return noContent();
  }

  private setProjectStatus(project: ProjectDto, action: string, body: Body | null): DemoResponse {
    const [from, to, rule] = STATUS_CHANGES[action];
    if (!from.includes(project.status)) throw new Rejected(`${rule} Current status: ${project.status}.`);
    const endDate = action === 'complete' ? String(body?.['endDate'] ?? '') : null;
    if (endDate !== null && endDate < project.startDate)
      throw new Rejected(`The project starts on ${project.startDate}, so it cannot end on ${endDate}.`);
    Object.assign(project, { status: to, endDate });
    return noContent();
  }

  private deleteProject(project: ProjectDto): DemoResponse {
    const taskIds = project.tasks.map((task) => task.id);
    this.state.projects = this.state.projects.filter((other) => other !== project);
    for (const board of this.state.boards) {
      if (board.projectId === project.id) board.projectId = null;
      for (const card of board.columns.flatMap((column) => column.cards))
        if (card.ganttTaskId && taskIds.includes(card.ganttTaskId)) card.ganttTaskId = null;
    }
    return noContent();
  }

  private createTask(project: ProjectDto, body: Body): DemoResponse {
    const task: GanttTaskDto = {
      id: this.newId('task'),
      projectId: project.id,
      name: text(body, 'name', 'Name'),
      ...this.period(body),
      progressPercent: 0,
      parentTaskId: null,
      assignedUserId: null,
      dependencies: []
    };
    project.tasks.push(task);
    return created(task.id);
  }

  private updateTask(task: GanttTaskDto, field: string, body: Body): DemoResponse {
    if (field === 'name') task.name = text(body, 'name', 'Name');
    else if (field === 'assignee') task.assignedUserId = this.assignee(body);
    else if (field === 'schedule') Object.assign(task, this.period(body));
    else task.progressPercent = Number(body['progressPercent']);
    return noContent();
  }

  private deleteTask(project: ProjectDto, taskId: string): DemoResponse {
    const task = this.task(project, taskId);
    project.tasks = project.tasks.filter((other) => other !== task);
    for (const other of project.tasks) {
      other.dependencies = other.dependencies.filter((id) => id !== taskId);
      if (other.parentTaskId === taskId) other.parentTaskId = task.parentTaskId;
    }
    for (const card of this.state.boards.flatMap((board) => board.columns.flatMap((column) => column.cards)))
      if (card.ganttTaskId === taskId) card.ganttTaskId = null;
    return noContent();
  }

  private addDependency(project: ProjectDto, taskId: string, predecessorId: string): DemoResponse {
    const task = this.task(project, taskId);
    found(project.tasks.find((other) => other.id === predecessorId), 'Predecessor task', predecessorId);
    if (predecessorId === taskId) throw new Rejected('A task cannot depend on itself.');
    if (this.dependsOn(project, predecessorId, taskId)) throw new Rejected('Dependency would create a cycle.');
    if (task.dependencies.includes(predecessorId)) throw new Rejected(`Task already depends on '${predecessorId}'.`);
    task.dependencies.push(predecessorId);
    return created(predecessorId);
  }

  private dependsOn(project: ProjectDto, taskId: string, ancestorId: string): boolean {
    const dependencies = project.tasks.find((task) => task.id === taskId)?.dependencies ?? [];
    return dependencies.some((id) => id === ancestorId || this.dependsOn(project, id, ancestorId));
  }

  private createBoard(body: Body): DemoResponse {
    const id = this.newId('board');
    const projectId = (body['projectId'] as string | null) ?? null;
    if (projectId) this.project(projectId);
    this.state.boards.push({
      id,
      organizationId: DEMO_ORGANIZATION_ID,
      name: text(body, 'name', 'Name'),
      projectId,
      columns: ['To Do', 'In Progress', 'Done'].map((name, order) => this.newColumn(id, name, order))
    });
    return created(id);
  }

  private createLeaveRequest(caller: DemoUser, body: LeaveRequestDto): DemoResponse {
    const id = this.newId('leave');
    this.state.leaveRequests.push({
      id,
      organizationId: DEMO_ORGANIZATION_ID,
      requesterId: caller.id,
      type: body.type,
      ...this.period(body as unknown as Body),
      status: 'Pending',
      approverId: null,
      rejectionReason: null
    });
    return created(id);
  }

  private reviewLeaveRequest(caller: DemoUser, id: string, action: string, body: Body): DemoResponse {
    if (action !== 'cancel' && !this.canReview(caller)) return forbidden();
    const request = found(this.state.leaveRequests.find((candidate) => candidate.id === id), 'Leave request', id);
    if (action === 'cancel' && request.requesterId !== caller.id && caller.role !== 'Admin')
      throw new Rejected('Only the requester or an admin can cancel this request.');

    const outcome = ({ approve: 'Approved', reject: 'Rejected', cancel: 'Cancelled' } as const)[action as 'approve' | 'reject' | 'cancel'];
    if (request.status !== 'Pending')
      throw new Rejected(`Only a Pending request can be ${outcome.toLowerCase()}. Current status: ${request.status}.`);
    if (action === 'reject') request.rejectionReason = text(body, 'reason', 'Reason');
    if (action !== 'cancel') request.approverId = caller.id;
    request.status = outcome;
    return noContent();
  }

  private groupLeave(params: URLSearchParams): DemoResponse {
    const [from, to] = [params.get('from') ?? '', params.get('to') ?? ''];
    const own: GroupLeaveDto[] = this.state.leaveRequests
      .filter((request) => request.status === 'Pending' || request.status === 'Approved')
      .map(({ id, requesterId, type, startDate, endDate, status }) => ({
        id,
        requesterName: this.state.users.find((user) => user.id === requesterId)!.displayName,
        type,
        startDate,
        endDate,
        status
      }));
    const companies = [{ organizationId: DEMO_ORGANIZATION_ID, organizationName: DEMO_ORGANIZATION_NAME, leave: own }, ...this.state.otherCompanies];
    return ok(
      companies.map((company): OrganizationLeaveDto => ({
        ...company,
        leave: company.leave
          .filter((entry) => overlaps(entry, from, to))
          .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.requesterName.localeCompare(b.requesterName))
      }))
    );
  }

  private availability(params: URLSearchParams): DemoResponse {
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    const departmentId = params.get('departmentId');
    const projectId = params.get('projectId');
    const scope = departmentId ? this.withDescendants(departmentId) : null;
    const projects = projectId ? [this.project(projectId)] : this.state.projects;
    const cards = this.state.boards
      .filter((board) => !projectId || board.projectId === projectId)
      .flatMap((board) => board.columns.flatMap((column) => column.cards.map((card) => ({ board, column, card }))));

    const rows: ResourceAvailabilityDto[] = this.state.users
      .filter((user) => !scope || (user.departmentId !== null && scope.has(user.departmentId)))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map(({ id, displayName, departmentId }) => ({
        userId: id,
        displayName,
        departmentId,
        approvedLeave: this.state.leaveRequests
          .filter((request) => request.requesterId === id && request.status === 'Approved' && overlaps(request, from, to))
          .map((request) => ({ id: request.id, startDate: request.startDate, endDate: request.endDate, type: request.type })),
        assignedTasks: projects
          .flatMap((project) => project.tasks)
          .filter((task) => task.assignedUserId === id && overlaps(task, from, to))
          .map((task) => ({ id: task.id, projectId: task.projectId, name: task.name, startDate: task.startDate, endDate: task.endDate })),
        assignedCards: cards
          .filter(({ card }) => card.assignedUserId === id)
          .map(({ board, column, card }) => ({ id: card.id, boardId: board.id, columnId: column.id, title: card.title }))
      }));
    return ok(rows);
  }

  private withDescendants(rootId: string): Set<string> {
    found(this.state.departments.find((department) => department.id === rootId), 'Department', rootId);
    const scope = new Set([rootId]);
    // A Set visits what is added while iterating, so this walks the whole subtree.
    for (const id of scope)
      for (const child of this.state.departments) if (child.parentDepartmentId === id) scope.add(child.id);
    return scope;
  }

  private canReview(user: DemoUser): boolean {
    return user.role === 'Approver' || user.role === 'Admin';
  }

  private period(body: Body): { startDate: string; endDate: string } {
    const startDate = String(body['startDate'] ?? '');
    const endDate = String(body['endDate'] ?? '');
    if (endDate < startDate) throw new Rejected('End date cannot precede start date.');
    return { startDate, endDate };
  }

  private assignee(body: Body): string | null {
    const userId = (body['userId'] as string | null) ?? null;
    if (userId) found(this.state.users.find((user) => user.id === userId), 'User', userId);
    return userId;
  }

  private project(id: string): ProjectDto {
    return found(this.state.projects.find((project) => project.id === id), 'Project', id);
  }

  private task(project: ProjectDto, id: string): GanttTaskDto {
    return found(project.tasks.find((task) => task.id === id), 'Task', id);
  }

  private board(id: string): BoardDetailDto {
    return found(this.state.boards.find((board) => board.id === id), 'Board', id);
  }

  private column(board: BoardDetailDto, id: string): KanbanColumnDto {
    return found(board.columns.find((column) => column.id === id), 'Column', id);
  }

  private card(column: KanbanColumnDto, id: string): KanbanCardDto {
    return found(column.cards.find((card) => card.id === id), 'Card', id);
  }

  private newColumn(boardId: string, name: string, order: number): KanbanColumnDto {
    return { id: this.newId('column'), boardId, name, order, cards: [] };
  }

  private newId(kind: string): string {
    return `${kind}-new-${this.nextId++}`;
  }
}
