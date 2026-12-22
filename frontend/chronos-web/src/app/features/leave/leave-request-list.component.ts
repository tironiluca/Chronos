import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { LeaveRequestDto } from '../../core/api/leave.model';
import { LeaveService } from '../../core/api/leave.service';
import { UserService } from '../../core/api/user.service';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/ui/icon.component';
import { dayCount, formatDateRange } from '../../shared/format';
import { errorMessage } from '../../shared/http-error';

@Component({
  selector: 'chronos-leave-request-list',
  imports: [IconComponent],
  template: `
    @if (resource.isLoading() && !resource.value()) {
      <div class="skeleton-list">
        <div class="skeleton"></div>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
      </div>
    }
    @if (resource.error()) {
      <p class="error">Could not load leave requests.</p>
    }
    @if (actionError()) {
      <p class="error" role="alert">{{ actionError() }}</p>
    }
    <ul class="leave-list">
      @for (request of resource.value(); track request.id) {
        <li class="leave-row">
          <span class="icon-tile"><chronos-icon name="leave" [size]="18" /></span>
          <div class="leave-body">
            <div class="leave-top">
              <span class="item-title">{{ typeLabel(request.type) }}</span>
              <span class="badge" [class]="'badge badge-' + request.status.toLowerCase()">{{ request.status }}</span>
            </div>
            <span class="item-meta">
              @if (canReview() && requesterName(request); as name) {
                {{ name }} ·
              }
              {{ range(request.startDate, request.endDate) }} · {{ days(request.startDate, request.endDate) }}
              {{ days(request.startDate, request.endDate) === 1 ? 'day' : 'days' }}
            </span>
            @if (request.rejectionReason) {
              <span class="item-meta">Reason: {{ request.rejectionReason }}</span>
            }
            @if (request.status === 'Pending' && (canReview() || canCancel(request))) {
              <div class="actions leave-actions">
                @if (canReview()) {
                  <button type="button" class="btn-success btn-sm" (click)="approve(request.id)">
                    <chronos-icon name="check" [size]="15" /> Approve
                  </button>
                  @if (rejectingId() === request.id) {
                    <input
                      class="reason"
                      aria-label="Reason for rejecting"
                      [value]="rejectionReason()"
                      (input)="rejectionReason.set($any($event.target).value)"
                      placeholder="Reason for rejecting" />
                    <button type="button" class="btn-danger btn-sm" (click)="confirmReject(request.id)">Confirm reject</button>
                  } @else {
                    <button type="button" class="btn-sm" (click)="startReject(request.id)">Reject</button>
                  }
                }
                @if (canCancel(request)) {
                  <button type="button" class="btn-ghost btn-sm" (click)="cancel(request.id)">Cancel</button>
                }
              </div>
            }
          </div>
        </li>
      } @empty {
        @if (!resource.isLoading() && !resource.error()) {
          <li class="empty">
            <span class="empty-icon"><chronos-icon name="inbox" /></span>
            <strong>No leave requests yet</strong>
            <p>{{ canReview() ? 'Requests from your organization show up here for approval.' : 'Requests you submit show up here with their approval status.' }}</p>
          </li>
        }
      }
    </ul>
  `,
  styles: `
    .leave-row {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-3) 0;
      border-bottom: 1px solid var(--color-border-light);

      &:first-child {
        padding-top: 0;
      }

      &:last-child {
        border-bottom: none;
        padding-bottom: 0;
      }
    }

    .leave-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }

    .leave-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .leave-actions {
      margin-top: var(--space-2);
    }

    .reason {
      height: 32px;
      flex: 1 1 180px;
      font-size: var(--font-size-sm);
    }

    .skeleton-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);

      .skeleton {
        height: 44px;
      }
    }
  `
})
export class LeaveRequestListComponent {
  private readonly leaveService = inject(LeaveService);
  private readonly authService = inject(AuthService);
  protected readonly resource = this.leaveService.leaveRequestsResource();
  private readonly directory = inject(UserService).directoryResource();
  private readonly namesById = computed(
    () => new Map((this.directory.value() ?? []).map((user) => [user.id, user.displayName]))
  );
  protected readonly rejectingId = signal<string | null>(null);
  protected readonly rejectionReason = signal('');
  protected readonly actionError = signal<string | null>(null);

  // These two only decide which buttons are worth showing; the server enforces the same rules
  // (ApproverOrAdmin on approve/reject, requester-or-Admin on cancel -- see LeaveEndpoints).
  protected readonly canReview = computed(() => this.authService.hasRole('Approver', 'Admin'));

  protected canCancel(request: LeaveRequestDto): boolean {
    return request.requesterId === this.authService.userId() || this.authService.hasRole('Admin');
  }

  private static readonly typeLabels: Record<string, string> = {
    Vacation: 'Vacation',
    SickLeave: 'Sick leave',
    Unpaid: 'Unpaid leave',
    Compensatory: 'Compensatory time'
  };

  protected typeLabel(type: string): string {
    return LeaveRequestListComponent.typeLabels[type] ?? type;
  }

  protected requesterName(request: LeaveRequestDto): string | undefined {
    return this.namesById().get(request.requesterId);
  }

  protected range(start: string, end: string): string {
    return formatDateRange(start, end);
  }

  protected days(start: string, end: string): number {
    return dayCount(start, end);
  }

  refresh(): void {
    this.resource.reload();
  }

  // approve/reject/cancel: the server derives approver/requester identity from the caller's JWT
  // (see LeaveEndpoints), so these only ever send the leave request id, never the current user's own.
  approve(id: string): void {
    this.mutate(this.leaveService.approve(id), 'Could not approve the request.');
  }

  protected startReject(id: string): void {
    this.rejectionReason.set('');
    this.rejectingId.set(id);
  }

  confirmReject(id: string): void {
    const reason = this.rejectionReason();
    if (!reason) return;

    this.mutate(this.leaveService.reject(id, reason), 'Could not reject the request.', () => {
      this.rejectingId.set(null);
      this.rejectionReason.set('');
    });
  }

  cancel(id: string): void {
    this.mutate(this.leaveService.cancel(id), 'Could not cancel the request.');
  }

  // Reloads on failure too: the usual reason is that someone else has already handled the request,
  // so the list on screen is out of date.
  private mutate(request: Observable<unknown>, fallbackError: string, onSuccess?: () => void): void {
    this.actionError.set(null);
    request.subscribe({
      next: () => {
        onSuccess?.();
        this.resource.reload();
      },
      error: (err) => {
        this.actionError.set(errorMessage(err, fallbackError));
        this.resource.reload();
      }
    });
  }
}
