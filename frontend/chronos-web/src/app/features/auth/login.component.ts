import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui/icon.component';
import { AuthService } from '../../core/auth/auth.service';
import { OrganizationService } from '../../core/organizations/organization.service';

@Component({
  selector: 'chronos-login',
  imports: [RouterLink, IconComponent],
  template: `
    <div class="auth-page">
      <a class="auth-brand" routerLink="/login">
        <span class="brand-mark"><chronos-icon name="clock" [size]="18" [strokeWidth]="2.2" /></span>
        Chronos
      </a>
      <form class="auth-card" (submit)="onSubmit($event)">
        <h1>Log in</h1>
        <p class="auth-subtitle">Welcome back. Sign in to your workspace.</p>
        <label>
          Email
          <input type="email" autocomplete="email" inputmode="email" [value]="email()" (input)="email.set($any($event.target).value)" />
        </label>
        <label>
          Password
          <input type="password" autocomplete="current-password" [value]="password()" (input)="password.set($any($event.target).value)" />
        </label>
        <button type="submit" [disabled]="submitting()">Log in</button>
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        <div class="auth-footer">
          <p>New here? Open the invitation link from your organization&rsquo;s Admin.</p>
          @if (registration.value()?.open) {
            <p>Setting up a team? <a routerLink="/register-organization">Register your organization</a></p>
          }
        </div>
      </form>
    </div>
  `,
  styleUrl: './auth.styles.scss'
})
export class LoginComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly registration = inject(OrganizationService).registrationResource();
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  onSubmit(event: Event): void {
    event.preventDefault();
    this.error.set(null);
    this.submitting.set(true);

    this.authService.login({ email: this.email(), password: this.password() }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.router.navigateByUrl('/leave');
      },
      error: (err) => {
        this.submitting.set(false);
        // Only a 401 is about the credentials -- don't send someone off to recheck their password
        // because the API is unreachable.
        this.error.set(err?.status === 401 ? 'Invalid email or password.' : 'Could not log in. Try again in a moment.');
      }
    });
  }
}
