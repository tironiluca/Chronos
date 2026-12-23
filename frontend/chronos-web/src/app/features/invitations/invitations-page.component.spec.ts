import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { InvitationDto } from '../../core/api/invitation.model';
import { InvitationService } from '../../core/api/invitation.service';
import { InvitationsPageComponent } from './invitations-page.component';

describe('InvitationsPageComponent', () => {
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  const open: InvitationDto[] = [
    { id: 'i1', email: 'bea@example.com', role: 'Employee', expiresAtUtc: inDays(3) },
    { id: 'i2', email: 'carl@example.com', role: 'Admin', expiresAtUtc: inDays(-1) }
  ];
  const reload = jest.fn();
  const invite = jest.fn();
  const withdraw = jest.fn();
  let fixture: ComponentFixture<InvitationsPageComponent>;

  beforeEach(() => {
    [reload, invite, withdraw].forEach((mock) => mock.mockReset());
    TestBed.configureTestingModule({
      imports: [InvitationsPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: InvitationService,
          useValue: {
            invitationsResource: () => ({ value: signal(open), isLoading: signal(false), error: signal(undefined), reload }),
            invite,
            withdraw
          }
        }
      ]
    });
    fixture = TestBed.createComponent(InvitationsPageComponent);
    fixture.detectChanges();
  });

  function submit(email: string, role: string): void {
    const input = fixture.nativeElement.querySelector('input[type=email]');
    input.value = email;
    input.dispatchEvent(new Event('input'));
    const select = fixture.nativeElement.querySelector('select');
    select.value = role;
    select.dispatchEvent(new Event('change'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  const link = () => fixture.nativeElement.querySelector('.link input') as HTMLInputElement | null;

  it('invites with the chosen role and shows a link that opens the join page with the token', () => {
    invite.mockReturnValue(of({ id: 'i3', token: 'tok_-3', expiresAtUtc: inDays(7) }));

    submit(' dana@example.com ', 'Approver');

    expect(invite).toHaveBeenCalledWith({ email: 'dana@example.com', role: 'Approver' });
    expect(link()!.value).toBe('http://localhost/register#tok_-3');
    expect(reload).toHaveBeenCalled();
  });

  it('shows why an invitation was refused, and no link', () => {
    invite.mockReturnValue(throwError(() => ({ error: "'bea@example.com' already belongs to your organization." })));

    submit('bea@example.com', 'Employee');

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('already belongs');
    expect(link()).toBeNull();
  });

  it('lists who has not joined, and says which invitations have expired', () => {
    const rows = [...fixture.nativeElement.querySelectorAll('.item-row')].map((row) => row.textContent);

    expect(rows[0]).toMatch(/bea@example\.com.*Employee · expires /s);
    expect(rows[1]).toMatch(/carl@example\.com.*Admin · expired/s);
  });

  it('withdraws an invitation', () => {
    withdraw.mockReturnValue(of(undefined));

    fixture.nativeElement.querySelector('[aria-label="Withdraw bea@example.com"]').click();

    expect(withdraw).toHaveBeenCalledWith('i1');
    expect(reload).toHaveBeenCalled();
  });
});
