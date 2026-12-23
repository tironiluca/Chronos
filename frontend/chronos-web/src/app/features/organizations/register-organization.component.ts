import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/ui/icon.component';
import { OrganizationService } from '../../core/organizations/organization.service';
import { errorMessage } from '../../shared/http-error';

@Component({
  selector: 'chronos-register-organization',
  imports: [RouterLink, IconComponent],
  template: `
    <div class="auth-page">
      <a class="auth-brand" routerLink="/login">
        <span class="brand-mark"><chronos-icon name="clock" [size]="18" [strokeWidth]="2.2" /></span>
        Chronos
      </a>
      <form class="auth-card" (submit)="onSubmit($event)">
        <h1>Register organization</h1>
        @if (registration.value()?.open === false) {
          <p class="auth-subtitle">New organizations can&rsquo;t be created here.</p>
        } @else {
          <p class="auth-subtitle">You become its first Admin and invite the others.</p>
          <label>
            Organization name
            <input type="text" autocomplete="organization" required [value]="name()" (input)="name.set($any($event.target).value)" />
          </label>
          <label>
            Organization code
            <input
              type="text"
              required
              placeholder="Short unique code, e.g. ACME"
              [value]="code()"
              (input)="code.set($any($event.target).value)"
            />
          </label>
          <label>
            Your name
            <input type="text" autocomplete="name" required [value]="displayName()" (input)="displayName.set($any($event.target).value)" />
          </label>
          <label>
            Email
            <input type="email" autocomplete="username" required [value]="email()" (input)="email.set($any($event.target).value)" />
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
          <button type="submit" [disabled]="submitting()">Create organization</button>
        }
        <div class="auth-footer">
          <p>Joining a team? Open the invitation link from its Admin.</p>
          <p>Already have an account? <a routerLink="/login">Log in</a></p>
        </div>
      </form>
    </div>
  `,
  styleUrl: '../auth/auth.styles.scss'
})
export class RegisterOrganizationComponent {
  private readonly organizationService = inject(OrganizationService);
  private readonly authService = inject(AuthService);

  // Until this says closed, or if it can't be loaded, the form is there: the server decides anyway.
  protected readonly registration = this.organizationService.registrationResource();
  protected readonly name = signal('');
  protected readonly code = signal('');
  protected readonly displayName = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  onSubmit(event: Event): void {
    event.preventDefault();
    this.error.set(null);
    this.submitting.set(true);

    const account = { email: this.email(), password: this.password() };
    this.organizationService
      .register({ name: this.name(), code: this.code(), displayName: this.displayName(), ...account })
      .subscribe({
        next: () => this.authService.enter(account, '/invitations'),
        error: (err) => {
          this.submitting.set(false);
          this.error.set(errorMessage(err, 'Could not create the organization. Try again in a moment.'));
        }
      });
  }
}
