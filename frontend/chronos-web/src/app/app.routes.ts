import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'leave'
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register.component').then((m) => m.RegisterComponent)
  },
  {
    path: 'register-organization',
    loadComponent: () =>
      import('./features/organizations/register-organization.component').then(
        (m) => m.RegisterOrganizationComponent
      )
  },
  {
    path: 'leave',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/leave/leave-requests-page.component').then((m) => m.LeaveRequestsPageComponent)
  },
  {
    path: 'group-leave',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/leave/group-leave-page.component').then((m) => m.GroupLeavePageComponent)
  },
  {
    path: 'projects',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/projects/projects-page.component').then((m) => m.ProjectsPageComponent)
  },
  {
    // projectId is bound to ProjectGanttPageComponent's input via withComponentInputBinding.
    path: 'projects/:projectId/gantt',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/gantt/project-gantt-page.component').then((m) => m.ProjectGanttPageComponent)
  },
  {
    path: 'project-load',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/projects/project-load-page.component').then((m) => m.ProjectLoadPageComponent)
  },
  {
    path: 'departments',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/departments/department-management-page.component').then(
        (m) => m.DepartmentManagementPageComponent
      )
  },
  {
    path: 'invitations',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/invitations/invitations-page.component').then((m) => m.InvitationsPageComponent)
  },
  {
    path: 'boards',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/kanban/kanban-boards-page.component').then((m) => m.KanbanBoardsPageComponent)
  },
  {
    path: 'availability',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/availability/availability-calendar-page.component').then(
        (m) => m.AvailabilityCalendarPageComponent
      )
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password-page.component').then((m) => m.ChangePasswordPageComponent)
  },
  {
    path: '**',
    redirectTo: 'leave'
  }
];
