import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// Called before there is a session. Never sending them a token keeps a stale one out of the request,
// and their 401 means a wrong password, not an ended session.
const ANONYMOUS_URLS = ['/api/auth/login', '/api/auth/invitation', '/api/auth/register'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (ANONYMOUS_URLS.includes(req.url)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const token = authService.isAuthenticated() ? authService.token() : null;

  if (!token) {
    return next(req);
  }

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      // A rejected token means the session is over (there's no refresh flow). Reacting to the 401
      // is what ends it in an open tab: isAuthenticated is a computed, and the clock passing
      // expiresAtUtc isn't a signal change that would re-evaluate it. The token comparison keeps a
      // late 401 from a previous session from logging out the one that replaced it.
      if (error instanceof HttpErrorResponse && error.status === 401 && authService.token() === token) {
        authService.logout();
      }
      return throwError(() => error);
    })
  );
};
