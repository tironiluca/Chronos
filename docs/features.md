# Features

Every page of the app and the rules behind it. The matching endpoints are in [api.md](api.md). To
click through it yourself, open the [demo](https://tironiluca.github.io/Chronos/demo/): its box in the
corner switches between an Admin, an Approver and Employees.

## Projects

The list shows each project with its status, number of tasks and overall progress. Opening one shows
its Gantt chart and, below it, the tasks in order of start date.

- Drag a bar to reschedule a task, its end to change the length, its handle to set the progress. The
  same fields can be edited in the task list, along with the name, the assignee and the dependencies.
- A task can depend on others in the same project. A dependency that would make a circle is refused.
- A task can be deleted from the list. Tasks that depended on it no longer do, and cards that point at it
  stay without the link.
- Dependencies inform, they don't enforce: dragging a bar on the chart takes its dependent tasks
  along, while changing dates in the list moves that task only.
- *Edit project* changes the name, the code, which is unique in the organization, and the start date. The
  tasks keep their dates.
- A project goes from *Planned* to *Active* to *Completed*, with the day it ended. An active one can be put
  on hold, and any that isn't completed can be cancelled. Resuming or reopening makes it active again,
  even if it was only planned before. The status only informs: tasks can be edited in any of them.
- Only an Admin can delete a project. Its tasks go with it and can't be brought back; its boards stay, on
  their own.

## Project load

One row per project and one column per week of the quarter; a cell counts the tasks running that
week. Chips narrow the rows to the projects you pick.

## Boards

A board starts with *To Do*, *In Progress* and *Done*, and takes more columns. Drag a card to
another column, or up and down in its own; a line shows where it lands. The *Move…* list on the card does
the same without dragging. A new card goes to the bottom. A card can have an assignee.

The pencil next to a board, a column or a card renames or deletes it. A column has to be empty first; a
board takes its cards with it. What is deleted is gone for the whole company, and can't be brought back.

A board can belong to a project. Its cards can then point at the project's tasks, and the board and
the project link to each other.

## Leave

Vacation, sick leave, unpaid leave or compensatory time, for a range of days.

- A request starts as *Pending*. An Approver or Admin approves it, or rejects it with a reason.
- The requester, or an Admin, can cancel it while it is pending.
- Employees see their own requests. Approvers and Admins see the whole organization's.

*Group leave* shows a month of leave in every company, for one company or all of them: who, which kind,
from when to when, and whether it is approved yet. Only a group Admin has this page. There is nothing to
approve on it, that stays with each company's own Approvers and Admins, and rejected or cancelled
requests aren't shown.

## Availability

One row per person and one column per day of the month, marked where they are on approved leave.
Pending requests don't show. Picking a department includes the departments under it; picking a project
keeps only the people with tasks or cards in it.

## Organizations and roles

Each company in the group is an organization, and nobody reads or changes another one's data. The one
exception is a group Admin, who sees everyone's leave.
Departments can be nested, and a person belongs to at most one.

| | Employee | Approver | Admin |
|---|:-:|:-:|:-:|
| Projects, tasks, boards, cards | ✓ | ✓ | ✓ |
| Delete a project | | | ✓ |
| Request leave, cancel their own | ✓ | ✓ | ✓ |
| See, approve and reject everyone's leave in their company | | ✓ | ✓ |
| Cancel anyone's pending request | | | ✓ |
| Invite people, create departments, set roles and departments | | | ✓ |

Whoever registers an organization is its first Admin. Everyone else joins with a personal link that an
Admin creates on the *Invitations* page, choosing the person's role, and sends to them. The link works
once, for 7 days, and can be withdrawn.

A group Admin is a person with an extra permission next to their role, which can be any of the three. Only
whoever runs the deployment [gives it out](deployment.md#group-admins), because anyone who registers an
organization is an Admin of it.

Changing a person's role or department later is only possible [through the API](api.md#accounts-and-access)
so far.

## Screenshots

All names are invented.

| | |
|---|---|
| ![The availability page: a month of approved leave, one row per person](screenshots/availability.png) Availability | ![A Kanban board linked to a project, with three columns of cards](screenshots/board.png) Board |
| ![Leave requests with approve and reject buttons, as an Admin sees them](screenshots/leave.png) Leave | ![Tasks per project and week of the quarter](screenshots/project-load.png) Project load |
| ![The Gantt page in the dark theme](screenshots/gantt-dark.png) Dark theme | ![The projects list on a phone, with the tab bar below](screenshots/phone.png) Phone |
