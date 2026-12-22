import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Never attach a token to the auth endpoints themselves -- avoids sending a stale token
  // alongside login/register and keeps those requests trivially testable in isolation.
  if (req.url.startsWith('/api/auth/')) {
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
