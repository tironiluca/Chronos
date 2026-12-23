import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InvitationPreview } from '../../core/auth/auth.model';
import { AuthService } from '../../core/auth/auth.service';
import { OrganizationService } from '../../core/organizations/organization.service';
import { errorMessage } from '../../shared/http-error';
import { IconComponent } from '../../shared/ui/icon.component';

// Where an invitation link leads: /register#<token>. Without one there is nothing to register into,
// so the page says how to get in.
@Component({
  selector: 'chronos-register',
  imports: [RouterLink, IconComponent],
  template: `
    <div class="auth-page">
      <a class="auth-brand" routerLink="/login">
        <span class="brand-mark"><chronos-icon name="clock" [size]="18" [strokeWidth]="2.2" /></span>
        Chronos
      </a>
      <form class="auth-card" (submit)="onSubmit($event)">
        @if (invitation(); as invited) {
          <h1>Join {{ invited.organizationName }}</h1>
          <p class="auth-subtitle">Choose a password and you&rsquo;re in.</p>
          <label>
            Email
            <input type="email" autocomplete="username" readonly [value]="invited.email" />
          </label>
          <label>
            Your name
            <input type="text" autocomplete="name" required [value]="displayName()" (input)="displayName.set($any($event.target).value)" />
          </label>
          <label>
            Password
            <input
              type="password"
              autocomplete="new-password"
              required
              placeholder="At least 8 characters"
              [value]="password()"
              (input)="password.set($any($event.target).value)" />
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button type="submit" [disabled]="submitting()">Join</button>
        } @else {
          <h1>Join your organization</h1>
          @if (linkError()) {
            <p class="error" role="alert">{{ linkError() }}</p>
          } @else if (token) {
            <p class="auth-subtitle">Checking your invitation…</p>
          } @else {
            <p class="auth-subtitle">You need an invitation link. An Admin of your organization can create one for you.</p>
          }
        }
        <div class="auth-footer">
          <p>Already have an account? <a routerLink="/login">Log in</a></p>
          @if (registration.value()?.open) {
            <p>Setting up a team? <a routerLink="/register-organization">Register your organization</a></p>
          }
        </div>
      </form>
    </div>
  `,
  styleUrl: './auth.styles.scss'
})
export class RegisterComponent {
  private readonly authService = inject(AuthService);

  protected readonly registration = inject(OrganizationService).registrationResource();
  protected token: string | null = null;
  protected readonly invitation = signal<InvitationPreview | null>(null);
  protected readonly linkError = signal<string | null>(null);
  protected readonly displayName = signal('');
  protected readonly password = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Not the snapshot: opening a second link in the same tab only changes the fragment.
    inject(ActivatedRoute)
      .fragment.pipe(takeUntilDestroyed())
      .subscribe((token) => this.open(token));
  }

  private open(token: string | null): void {
    this.token = token;
    this.invitation.set(null);
    this.linkError.set(null);
    if (!token) return;

    this.authService.lookUpInvitation(token).subscribe({
      next: (invitation) => this.invitation.set(invitation),
      error: (err) => this.linkError.set(errorMessage(err, 'Could not check your invitation. Try again in a moment.'))
    });
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    const invitation = this.invitation();
    if (!this.token || !invitation) return;
    this.error.set(null);
    this.submitting.set(true);

    const password = this.password();
    this.authService.register({ invitationToken: this.token, displayName: this.displayName(), password }).subscribe({
      next: () => this.authService.enter({ email: invitation.email, password }, '/leave'),
      error: (err) => {
        this.submitting.set(false);
        this.error.set(errorMessage(err, 'Could not create your account. Try again in a moment.'));
      }
    });
  }
}
