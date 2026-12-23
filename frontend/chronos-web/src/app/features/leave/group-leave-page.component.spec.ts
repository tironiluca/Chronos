import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OrganizationLeaveDto } from '../../core/api/leave.model';
import { LeaveService } from '../../core/api/leave.service';
import { month } from '../../shared/month';
import { GroupLeavePageComponent } from './group-leave-page.component';

const companies: OrganizationLeaveDto[] = [
  { organizationId: 'o1', organizationName: 'North', leave: [] },
  {
    organizationId: 'o2',
    organizationName: 'South',
    leave: [
      { id: 'l1', requesterName: 'Ada', type: 'SickLeave', startDate: '2026-08-03', endDate: '2026-08-03', status: 'Approved' },
      { id: 'l2', requesterName: 'Bea', type: 'Vacation', startDate: '2026-08-10', endDate: '2026-08-14', status: 'Pending' }
    ]
  }
];

describe('GroupLeavePageComponent', () => {
  function setup() {
    let period!: () => { from: string; to: string };
    const service = {
      groupLeaveResource: (source: typeof period) => {
        period = source;
        return { value: computed(() => companies), isLoading: signal(false), error: signal(undefined), reload: jest.fn() };
      }
    };
    TestBed.configureTestingModule({ imports: [GroupLeavePageComponent], providers: [{ provide: LeaveService, useValue: service }] });
    const fixture = TestBed.createComponent(GroupLeavePageComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    return { fixture, element, period: () => period(), cards: () => [...element.querySelectorAll('section.card')].map((card) => card.textContent!) };
  }

  it('lists every company with who is away, for how long, and whether it is approved', () => {
    const { cards } = setup();

    expect(cards()).toHaveLength(2);
    expect(cards()[0]).toContain('Nobody is away this month.');
    expect(cards()[1]).toMatch(/Ada.*Sick leave · .* · 1 day.*Approved/s);
    expect(cards()[1]).toMatch(/Bea.*Vacation · .* · 5 days.*Pending/s);
  });

  it('has nothing to approve, reject or cancel with', () => {
    const { element } = setup();

    expect([...element.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))).toEqual(['Previous month', 'Next month']);
  });

  it('asks for the month it shows', () => {
    const { fixture, element, period } = setup();
    expect(period()).toMatchObject({ from: month(0).from, to: month(0).to });

    element.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click();
    fixture.detectChanges();

    expect(period()).toMatchObject({ from: month(1).from, to: month(1).to });
    expect(element.querySelector('.stepper-label')!.textContent).toBe(month(1).label);
  });

  it('narrows to one company, and keeps it from month to month', () => {
    const { fixture, element, cards } = setup();
    const select = element.querySelector('select')!;

    select.value = 'o2';
    select.dispatchEvent(new Event('change'));
    element.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click();
    fixture.detectChanges();

    expect(cards()).toHaveLength(1);
    expect(cards()[0]).toContain('South');
    expect(select.value).toBe('o2');
  });
});
