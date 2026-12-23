import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, filter, finalize, fromEvent, map, of, share, tap } from 'rxjs';
import { ChangePasswordPayload, InvitationPreview, LoginPayload, LoginResult, RegisterPayload, UserRole } from './auth.model';

const STORAGE_KEY = 'chronos.session';

// A token this close to its end might not survive the trip.
const RENEW_BEFORE_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly session = signal<LoginResult | null>(this.readStoredSession());

  private renewal: Observable<LoginResult> | null = null;

  // Signed in as far as this browser knows, whether or not the token has expired: the next request
  // renews it, or finds out that the session is over and ends it here.
  readonly isAuthenticated = computed(() => this.session() !== null);

  readonly token = computed(() => this.session()?.token ?? null);
  readonly userId = computed(() => this.session()?.userId ?? null);
  readonly organizationId = computed(() => this.session()?.organizationId ?? null);
  readonly email = computed(() => this.session()?.email ?? null);
  readonly displayName = computed(() => this.session()?.displayName ?? null);
  readonly role = computed<UserRole | null>(() => this.session()?.role ?? null);
  readonly isGroupAdmin = computed(() => this.session()?.isGroupAdmin ?? false);

  constructor() {
    // Another tab renewed the token, logged out or signed in as someone else. The cookie behind the
    // session is shared, so this tab has to follow.
    fromEvent<StorageEvent>(inject(DOCUMENT).defaultView!, 'storage')
      .pipe(
        filter((event) => event.key === STORAGE_KEY),
        takeUntilDestroyed()
      )
      .subscribe(() => this.follow(this.readStoredSession()));
  }

  // The token to send now, renewed first if it has expired. Null when nobody is signed in.
  freshToken(): Observable<string | null> {
    const current = this.session();
    const expired = current !== null && new Date(current.expiresAtUtc).getTime() - Date.now() < RENEW_BEFORE_MS;
    return expired ? this.renew(current.token) : of(this.token());
  }

  // Replaces a token, once for all the requests that find it expired at the same time.
  renew(old: string): Observable<string | null> {
    if (this.token() !== old) return of(this.token());

    this.renewal ??= this.http.post<LoginResult>('/api/auth/refresh', null).pipe(
      tap({
        // Not if this tab has logged out or changed person while waiting.
        next: (result) => this.token() === old && this.setSession(result),
        // Any other failure says nothing about the session, so it stays and the next request tries again.
        error: (error: HttpErrorResponse) => error.status === 401 && this.token() === old && this.endSession()
      }),
      finalize(() => (this.renewal = null)),
      share()
    );
    return this.renewal.pipe(map(() => this.token()));
  }

  login(payload: LoginPayload) {
    return this.http
      .post<LoginResult>('/api/auth/login', payload)
      .pipe(tap((result) => this.setSession(result)));
  }

  // Straight in after creating an account. If that fails the account still exists, so on to the login page.
  enter(account: LoginPayload, path: string): void {
    this.login(account).subscribe({
      next: () => this.router.navigateByUrl(path),
      error: () => this.router.navigateByUrl('/login')
    });
  }

  lookUpInvitation(token: string) {
    return this.http.post<InvitationPreview>('/api/auth/invitation', { token });
  }

  register(payload: RegisterPayload) {
    return this.http.post<string>('/api/auth/register', payload);
  }

  // This session goes on; the server ends the person's others.
  changePassword(payload: ChangePasswordPayload) {
    return this.http.post<void>('/api/auth/change-password', payload);
  }

  logout(): void {
    // Not waited for: without a connection this browser still forgets the session.
    this.http.post('/api/auth/logout', null).subscribe({ error: () => undefined });
    this.endSession();
  }

  hasRole(...roles: UserRole[]): boolean {
    const current = this.role();
    return current !== null && roles.includes(current);
  }

  private endSession(): void {
    this.session.set(null);
    this.clearStoredSession();
    this.router.navigateByUrl('/login');
  }

  private async follow(next: LoginResult | null): Promise<void> {
    const previous = this.userId();
    this.session.set(next);
    if (previous === null || previous === next?.userId) return;

    // By way of the login page, so that whatever is open loads again as the new person.
    await this.router.navigateByUrl('/login', { skipLocationChange: next !== null });
    if (next) await this.router.navigateByUrl('/leave');
  }

  private setSession(result: LoginResult): void {
    this.session.set(result);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    } catch {
      // Storage can be unavailable (private browsing, quota) -- the session still works
      // in-memory for this tab, it just won't survive a reload.
    }
  }

  private readStoredSession(): LoginResult | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as LoginResult) : null;
    } catch {
      return null;
    }
  }

  private clearStoredSession(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to do if storage is unavailable -- in-memory state is already cleared.
    }
  }
}
