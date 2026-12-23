import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../shared/http-error';

const MIN_LENGTH = 8;

// Routed at /change-password, behind authGuard; linked next to "Log out". The checks here only save a
// round trip: the API makes them too, and also refuses the last few passwords.
@Component({
  selector: 'chronos-change-password-page',
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Change password</h1>
          <p class="page-subtitle">You stay signed in here. Your other devices are signed out within 15 minutes.</p>
        </div>
      </header>

      <section class="card">
        <form class="form-stack" (submit)="onSubmit($event)">
          <!-- Tells a password manager which account to update. -->
          <input type="text" autocomplete="username" hidden readonly [value]="authService.email() ?? ''" />
          <label>
            Current password
            <input type="password" autocomplete="current-password" required [value]="current()" (input)="current.set($any($event.target).value)" />
          </label>
          <label>
            New password
            <input
              type="password"
              autocomplete="new-password"
              required
              aria-describedby="password-rules"
              [value]="next()"
              (input)="next.set($any($event.target).value)" />
          </label>
          <p class="hint" id="password-rules">At least ${MIN_LENGTH} characters, and none of your last 5 passwords.</p>
          <label>
            New password again
            <input type="password" autocomplete="new-password" required [value]="repeated()" (input)="repeated.set($any($event.target).value)" />
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          @if (changed()) {
            <p class="success" role="status">Your password is changed.</p>
          }
          <button type="submit" class="btn-block" [disabled]="submitting()">Change password</button>
        </form>
      </section>
    </div>
  `,
  styles: `
    .card {
      max-width: 420px;
    }

    .hint {
      margin: calc(-1 * var(--space-2)) 0 0;
      color: var(--color-text-muted);
      font-size: var(--font-size-xs);
    }
  `
})
export class ChangePasswordPageComponent {
  protected readonly authService = inject(AuthService);

  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly repeated = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly changed = signal(false);

  onSubmit(event: Event): void {
    event.preventDefault();
    this.changed.set(false);
    this.error.set(this.problem());
    if (this.error()) return;

    this.submitting.set(true);
    this.authService.changePassword({ currentPassword: this.current(), newPassword: this.next() }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.changed.set(true);
        for (const field of [this.current, this.next, this.repeated]) field.set('');
      },
      error: (err) => {
        this.submitting.set(false);
        this.error.set(errorMessage(err, 'Could not change the password. Try again in a moment.'));
      }
    });
  }

  private problem(): string | null {
    if (!this.current()) return 'Enter your current password.';
    if (this.next().length < MIN_LENGTH) return `The new password needs at least ${MIN_LENGTH} characters.`;
    if (this.next() === this.current()) return 'The new password must be different from the current one.';
    if (this.next() !== this.repeated()) return 'The new password is not the same in both fields.';
    return null;
  }
}
