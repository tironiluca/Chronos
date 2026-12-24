import { BoardDetailDto } from '../core/api/board.model';
import { DepartmentDto } from '../core/api/department.model';
import { InvitationDto } from '../core/api/invitation.model';
import { GroupLeaveDto, LeaveRequestDto, LeaveStatus, LeaveType, OrganizationLeaveDto } from '../core/api/leave.model';
import { GanttTaskDto, ProjectDto, ProjectStatus } from '../core/api/project.model';
import { UserDirectoryEntryDto } from '../core/api/user.model';
import { UserRole } from '../core/auth/auth.model';
import { isoDate, startOfIsoWeek } from '../features/projects/iso-week';

export const DEMO_ORGANIZATION_ID = 'demo-org';
export const DEMO_ORGANIZATION_NAME = 'Alder Machines';

export interface DemoUser extends UserDirectoryEntryDto {
  email: string;
  role: UserRole;
  isGroupAdmin: boolean;
}

export interface DemoState {
  users: DemoUser[];
  departments: DepartmentDto[];
  projects: ProjectDto[];
  boards: BoardDetailDto[];
  leaveRequests: LeaveRequestDto[];
  invitations: InvitationDto[];
  // The group's other companies, of which only a group Admin sees anything.
  otherCompanies: OrganizationLeaveDto[];
}

const DAY_MS = 86_400_000;

// An invented company, typed with the app's own API models so a changed DTO breaks the build here
// rather than the demo. Every date is relative to the week of `today`, so the demo never looks old.
export function createDemoState(today: string): DemoState {
  const monday = startOfIsoWeek(new Date(`${today}T00:00:00Z`)).getTime();
  // week 0 = this week, weekday 1 = Monday.
  const on = (week: number, weekday: number) => isoDate(new Date(monday + (week * 7 + weekday - 1) * DAY_MS));

  const users: DemoUser[] = [
    user('ada', 'Ada Keller', 'Admin', 'dep-eng'),
    user('ben', 'Ben Ortiz', 'Approver', 'dep-ops'),
    user('cleo', 'Cleo Marsh', 'Employee', 'dep-aut'),
    user('dario', 'Dario Conti', 'Employee', 'dep-aut'),
    user('elin', 'Elin Berg', 'Employee', 'dep-mec'),
    user('farid', 'Farid Nasser', 'Employee', 'dep-mec'),
    user('greta', 'Greta Holm', 'Employee', 'dep-log'),
    user('hugo', 'Hugo Lindt', 'Employee', 'dep-log')
  ];

  const departments: DepartmentDto[] = [
    department('dep-eng', 'Engineering', 'ENG', null),
    department('dep-aut', 'Automation', 'AUT', 'dep-eng'),
    department('dep-mec', 'Mechanical', 'MEC', 'dep-eng'),
    department('dep-ops', 'Operations', 'OPS', null),
    department('dep-log', 'Logistics', 'LOG', 'dep-ops')
  ];

  const projects: ProjectDto[] = [
    project('prj-l3u', 'Line 3 upgrade', 'L3U', 'Active', on(-3, 1), null, [
      task('l3u-survey', 'Site survey', on(-3, 1), on(-3, 4), 100, 'cleo'),
      task('l3u-design', 'Electrical design', on(-2, 1), on(-1, 3), 100, 'dario', ['l3u-survey']),
      task('l3u-frames', 'Build machine frames', on(-1, 2), on(1, 3), 65, 'elin', ['l3u-survey']),
      task('l3u-panels', 'Wire control panels', on(-1, 4), on(1, 2), 40, 'dario', ['l3u-design']),
      task('l3u-plc', 'Install PLC', on(1, 3), on(2, 2), 0, 'cleo', ['l3u-panels', 'l3u-frames']),
      task('l3u-tests', 'Commissioning tests', on(2, 3), on(3, 3), 0, 'cleo', ['l3u-plc']),
      task('l3u-handover', 'Training and handover', on(3, 4), on(4, 2), 0, 'ada', ['l3u-tests'])
    ]),
    project('prj-whm', 'Warehouse move', 'WHM', 'Planned', on(0, 3), null, [
      task('whm-layout', 'Rack layout', on(0, 3), on(1, 2), 20, 'greta'),
      task('whm-racks', 'Install racks', on(1, 3), on(3, 2), 0, 'farid', ['whm-layout']),
      task('whm-labels', 'Label locations', on(2, 4), on(3, 4), 0, 'hugo', ['whm-layout']),
      task('whm-stock', 'Move stock', on(4, 1), on(5, 3), 0, 'greta', ['whm-racks', 'whm-labels'])
    ]),
    project('prj-nrg', 'Energy monitoring', 'NRG', 'Active', on(-2, 1), null, [
      task('nrg-meters', 'Fit power meters', on(-2, 1), on(0, 2), 90, 'farid'),
      task('nrg-dash', 'Consumption dashboard', on(0, 1), on(2, 5), 25, 'dario'),
      task('nrg-report', 'First monthly report', on(4, 1), on(4, 3), 0, 'ada', ['nrg-meters', 'nrg-dash'])
    ])
  ];

  const boards: BoardDetailDto[] = [
    board('brd-l3u', 'Line 3 sprint', 'prj-l3u', {
      'To Do': [
        card('Order spare I/O modules', 'cleo', 'l3u-plc'),
        card('Book the crane for frame delivery', 'elin', 'l3u-frames'),
        card('Write operator checklist', null, 'l3u-handover')
      ],
      'In Progress': [card('Panel 2 wiring', 'dario', 'l3u-panels'), card('Weld frame B', 'elin', 'l3u-frames')],
      Done: [card('Cable schedule approved', 'dario', 'l3u-design'), card('Survey photos filed', 'cleo', 'l3u-survey')]
    }),
    board('brd-ops', 'Operations', null, {
      'To Do': [card('Renew forklift certificates', 'hugo', null), card('Compare pallet suppliers', null, null)],
      'In Progress': [card('Winter shift plan', 'ben', null)],
      Done: [card('Fire drill', 'greta', null)]
    }),
    board('brd-whm', 'Warehouse move', 'prj-whm', {
      'To Do': [card('Ask IT for scanner coverage', 'hugo', 'whm-labels'), card('Quote for floor marking', 'greta', 'whm-racks')],
      'In Progress': [card('Measure aisle widths', 'greta', 'whm-layout')],
      Done: []
    })
  ];

  const leaveRequests: LeaveRequestDto[] = [
    leave('ada', 'Vacation', on(3, 1), on(3, 5), 'Pending'),
    leave('cleo', 'Vacation', on(4, 1), on(5, 5), 'Pending'),
    leave('farid', 'Compensatory', on(1, 5), on(1, 5), 'Pending'),
    leave('elin', 'Vacation', on(1, 4), on(2, 3), 'Approved'),
    leave('dario', 'Vacation', on(0, 4), on(0, 5), 'Approved'),
    leave('hugo', 'Vacation', on(-1, 1), on(0, 2), 'Approved'),
    leave('greta', 'Unpaid', on(-2, 3), on(-2, 5), 'Approved'),
    leave('cleo', 'SickLeave', on(-1, 2), on(-1, 3), 'Approved'),
    leave('ben', 'Vacation', on(2, 1), on(2, 5), 'Approved'),
    leave('cleo', 'Vacation', on(2, 3), on(2, 5), 'Rejected', 'Commissioning starts that week.'),
    leave('hugo', 'Compensatory', on(1, 1), on(1, 1), 'Cancelled')
  ].map((request, i) => ({ ...request, id: `leave-${i + 1}` }));

  const invitations: InvitationDto[] = [
    { id: 'inv-iris', email: 'iris@example.com', role: 'Employee', expiresAtUtc: `${on(1, 1)}T12:00:00Z` }
  ];

  const otherCompanies: OrganizationLeaveDto[] = [
    company('Birch Logistics', [
      away('Ines Duarte', 'Vacation', on(-1, 3), on(0, 3), 'Approved'),
      away('Jonas Weber', 'SickLeave', on(0, 1), on(0, 2), 'Approved'),
      away('Kaya Demir', 'Vacation', on(2, 1), on(3, 5), 'Pending')
    ]),
    company('Cedar Services', [
      away('Lena Novak', 'Vacation', on(0, 2), on(1, 4), 'Approved'),
      away('Marco Rinaldi', 'Compensatory', on(1, 5), on(1, 5), 'Pending')
    ])
  ];

  return { users, departments, projects, boards, leaveRequests, invitations, otherCompanies };
}

function user(id: string, displayName: string, role: UserRole, departmentId: string): DemoUser {
  return { id, displayName, role, isGroupAdmin: role === 'Admin', departmentId, email: `${id}@example.com` };
}

function company(organizationName: string, leave: Omit<GroupLeaveDto, 'id'>[]): OrganizationLeaveDto {
  return { organizationId: organizationName, organizationName, leave: leave.map((entry, i) => ({ ...entry, id: `${organizationName}-${i}` })) };
}

function away(requesterName: string, type: LeaveType, startDate: string, endDate: string, status: LeaveStatus): Omit<GroupLeaveDto, 'id'> {
  return { requesterName, type, startDate, endDate, status };
}

function department(id: string, name: string, code: string, parentDepartmentId: string | null): DepartmentDto {
  return { id, organizationId: DEMO_ORGANIZATION_ID, name, code, parentDepartmentId };
}

function project(
  id: string,
  name: string,
  code: string,
  status: ProjectStatus,
  startDate: string,
  endDate: string | null,
  tasks: Omit<GanttTaskDto, 'projectId'>[]
): ProjectDto {
  return { id, name, code, status, startDate, endDate, tasks: tasks.map((t) => ({ ...t, projectId: id })) };
}

function task(
  id: string,
  name: string,
  startDate: string,
  endDate: string,
  progressPercent: number,
  assignedUserId: string | null,
  dependencies: string[] = []
): Omit<GanttTaskDto, 'projectId'> {
  return { id, name, startDate, endDate, progressPercent, assignedUserId, dependencies, parentTaskId: null };
}

type CardSeed = { title: string; assignedUserId: string | null; ganttTaskId: string | null };

function card(title: string, assignedUserId: string | null, ganttTaskId: string | null): CardSeed {
  return { title, assignedUserId, ganttTaskId };
}

function board(id: string, name: string, projectId: string | null, columns: Record<string, CardSeed[]>): BoardDetailDto {
  return {
    id,
    organizationId: DEMO_ORGANIZATION_ID,
    name,
    projectId,
    columns: Object.entries(columns).map(([columnName, cards], order) => {
      const columnId = `${id}-c${order}`;
      return {
        id: columnId,
        boardId: id,
        name: columnName,
        order,
        cards: cards.map((seed, i) => ({ ...seed, id: `${columnId}-${i}`, columnId }))
      };
    })
  };
}

function leave(
  requesterId: string,
  type: LeaveType,
  startDate: string,
  endDate: string,
  status: LeaveStatus,
  rejectionReason: string | null = null
): Omit<LeaveRequestDto, 'id'> {
  return {
    organizationId: DEMO_ORGANIZATION_ID,
    requesterId,
    type,
    startDate,
    endDate,
    status,
    approverId: status === 'Approved' || status === 'Rejected' ? 'ben' : null,
    rejectionReason
  };
}
