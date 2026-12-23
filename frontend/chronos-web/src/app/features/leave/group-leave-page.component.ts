import { Component, computed, inject, signal } from '@angular/core';
import { GroupLeaveDto, leaveTypeLabel } from '../../core/api/leave.model';
import { LeaveService } from '../../core/api/leave.service';
import { dayCount, formatDateRange } from '../../shared/format';
import { month } from '../../shared/month';
import { IconComponent } from '../../shared/ui/icon.component';

// Routed at /group-leave, behind authGuard; only group Admins see it in the navigation, and the API
// refuses everyone else. Nothing to approve here: that is up to each company.
@Component({
  selector: 'chronos-group-leave-page',
  imports: [IconComponent],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Group leave</h1>
          <p class="page-subtitle">Approved and pending leave in every company. Each company approves its own.</p>
        </div>
      </header>

      <div class="filters">
        <div class="stepper" role="group" aria-label="Month">
          <button type="button" aria-label="Previous month" (click)="shiftMonth(-1)"><chronos-icon name="chevron-left" /></button>
          <span class="stepper-label">{{ period().label }}</span>
          <button type="button" aria-label="Next month" (click)="shiftMonth(1)"><chronos-icon name="chevron-right" /></button>
        </div>
        <select aria-label="Company" (change)="companyId.set($any($event.target).value)">
          <option value="" [selected]="!companyId()">All companies</option>
          @for (company of resource.value(); track company.organizationId) {
            <option [value]="company.organizationId" [selected]="company.organizationId === companyId()">{{ company.organizationName }}</option>
          }
        </select>
      </div>

      @if (resource.error()) {
        <p class="error">Could not load the group's leave.</p>
      } @else if (resource.isLoading()) {
        <p class="empty-state">Loading…</p>
      }

      @for (company of companies(); track company.organizationId) {
        <section class="card">
          <div class="card-header">
            <h2>{{ company.organizationName }}</h2>
            <span class="badge badge-plain">{{ company.leave.length }}</span>
          </div>
          @for (leave of company.leave; track leave.id) {
            <div class="item-row">
              <span class="who">
                <span class="item-title">{{ leave.requesterName }}</span>
                <span class="item-meta">{{ details(leave) }}</span>
              </span>
              <span class="badge" [class]="'badge badge-' + leave.status.toLowerCase()">{{ leave.status }}</span>
            </div>
          } @empty {
            <p class="empty-state">Nobody is away this month.</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      align-items: center;

      @media (max-width: 767px) {
        .stepper,
        select {
          width: 100%;
          justify-content: space-between;
        }
      }
    }

    .who {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
  `
})
export class GroupLeavePageComponent {
  private readonly monthOffset = signal(0);
  protected readonly period = computed(() => month(this.monthOffset()));
  protected readonly companyId = signal('');

  protected readonly resource = inject(LeaveService).groupLeaveResource(this.period);
  protected readonly companies = computed(() =>
    (this.resource.value() ?? []).filter((company) => !this.companyId() || company.organizationId === this.companyId())
  );

  shiftMonth(delta: number): void {
    this.monthOffset.update((value) => value + delta);
  }

  protected details({ type, startDate, endDate }: GroupLeaveDto): string {
    const days = dayCount(startDate, endDate);
    return `${leaveTypeLabel(type)} · ${formatDateRange(startDate, endDate)} · ${days} ${days === 1 ? 'day' : 'days'}`;
  }
}
