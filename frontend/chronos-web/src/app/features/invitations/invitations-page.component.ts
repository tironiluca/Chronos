import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { InvitationDto } from '../../core/api/invitation.model';
import { InvitationService } from '../../core/api/invitation.service';
import { UserRole } from '../../core/auth/auth.model';
import { formatDate, todayIso } from '../../shared/format';
import { errorMessage } from '../../shared/http-error';
import { IconComponent } from '../../shared/ui/icon.component';

// Routed at /invitations, behind authGuard; only Admins see it in the navigation, and the API refuses
// everyone else. Chronos sends no mail, so the page shows the link once for the Admin to pass on.
@Component({
  selector: 'chronos-invitations-page',
  imports: [IconComponent],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Invitations</h1>
          <p class="page-subtitle">People join your organization with a personal link.</p>
        </div>
      </header>

      <div class="layout-split">
        <section class="card">
          <div class="card-header">
            <div>
              <h2>Invite someone</h2>
              <p class="card-subtitle">The link works once, for 7 days. Inviting someone again replaces it.</p>
            </div>
          </div>
          <form class="form-stack" (submit)="onSubmit($event)">
            <label>
              Email
              <input type="email" autocomplete="off" required [value]="email()" (input)="email.set($any($event.target).value)" />
            </label>
            <label>
              Role
              <select [value]="role()" (change)="role.set($any($event.target).value)">
                @for (option of roles; track option.role) {
                  <option [value]="option.role">{{ option.label }}</option>
                }
              </select>
            </label>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button type="submit" class="btn-block" [disabled]="submitting()">
              <chronos-icon name="link" [size]="17" /> Create link
            </button>
          </form>

          @if (link(); as created) {
            <div class="link" role="status">
              <label>
                Link for {{ created.email }}
                <input #url type="text" readonly [value]="created.url" (focus)="url.select()" />
              </label>
              <button type="button" (click)="copy(created.url)">{{ copied() ? 'Copied' : 'Copy link' }}</button>
              <p>Send it to them yourself. It can't be shown again.</p>
            </div>
          }
        </section>

        <section class="card">
          <div class="card-header">
            <h2>Not joined yet</h2>
            <span class="badge badge-plain">{{ resource.value()?.length ?? 0 }}</span>
          </div>
          @for (invitation of resource.value(); track invitation.id) {
            <div class="item-row">
              <span class="item-main">
                <span class="icon-tile"><chronos-icon name="invite" [size]="17" /></span>
                <span class="who">
                  <span class="item-title">{{ invitation.email }}</span>
                  <span class="item-meta">{{ invitation.role }} · {{ expiry(invitation) }}</span>
                </span>
              </span>
              <button type="button" class="btn-sm" [attr.aria-label]="'Withdraw ' + invitation.email" (click)="withdraw(invitation)">Withdraw</button>
            </div>
          } @empty {
            @if (resource.isLoading()) {
              <p class="empty-state">Loading…</p>
            } @else if (resource.error()) {
              <p class="error">Could not load invitations.</p>
            } @else {
              <div class="empty">
                <span class="empty-icon"><chronos-icon name="invite" /></span>
                <strong>No open invitations</strong>
                <p>Everyone you invited has joined.</p>
              </div>
            }
          }
          @if (listError()) {
            <p class="error" role="alert">{{ listError() }}</p>
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    .link {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: var(--space-2);
      margin-top: var(--space-4);
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-light);

      p {
        grid-column: 1 / -1;
        margin: 0;
        color: var(--color-text-muted);
        font-size: var(--font-size-xs);
      }
    }

    .who {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
  `
})
export class InvitationsPageComponent {
  private readonly invitations = inject(InvitationService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly roles: { role: UserRole; label: string }[] = [
    { role: 'Employee', label: 'Employee' },
    { role: 'Approver', label: 'Approver (approves leave)' },
    { role: 'Admin', label: 'Admin (manages people too)' }
  ];

  protected readonly resource = this.invitations.invitationsResource();
  protected readonly email = signal('');
  protected readonly role = signal<UserRole>('Employee');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly listError = signal<string | null>(null);
  protected readonly link = signal<{ email: string; url: string } | null>(null);
  protected readonly copied = signal(false);

  onSubmit(event: Event): void {
    event.preventDefault();
    const email = this.email().trim();
    this.error.set(null);
    this.link.set(null);
    this.copied.set(false);
    this.submitting.set(true);

    this.invitations.invite({ email, role: this.role() }).subscribe({
      next: ({ token }) => {
        this.submitting.set(false);
        this.link.set({ email, url: this.linkFor(token) });
        this.email.set('');
        this.resource.reload();
      },
      error: (err) => {
        this.submitting.set(false);
        this.error.set(errorMessage(err, 'Could not create the invitation. Try again in a moment.'));
      }
    });
  }

  withdraw(invitation: InvitationDto): void {
    this.listError.set(null);
    this.invitations.withdraw(invitation.id).subscribe({
      next: () => {
        if (this.link()?.email.toLowerCase() === invitation.email) this.link.set(null);
        this.resource.reload();
      },
      error: (err) => this.listError.set(errorMessage(err, 'Could not withdraw the invitation. Try again in a moment.'))
    });
  }

  async copy(url: string): Promise<void> {
    // Missing without HTTPS, and refusable: the field next to the button still has the link.
    await navigator.clipboard?.writeText(url).then(() => this.copied.set(true), () => undefined);
  }

  protected expiry(invitation: InvitationDto): string {
    const expires = new Date(invitation.expiresAtUtc);
    return expires.getTime() <= Date.now() ? 'expired' : `expires ${formatDate(todayIso(expires))}`;
  }

  // The token goes in the fragment, which browsers don't send to any server.
  private linkFor(token: string): string {
    const path = this.router.serializeUrl(this.router.createUrlTree(['/register'], { fragment: token }));
    return new URL(this.location.prepareExternalUrl(path), document.baseURI).href;
  }
}
