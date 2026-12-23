import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// These work without a token, or with the session cookie instead. Never sending them one keeps a
// stale one out of the request, and their 401 isn't a reason to renew anything.
const ANONYMOUS_URLS = [
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/invitation',
  '/api/auth/register'
];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (ANONYMOUS_URLS.includes(req.url)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const send = (token: string | null) => next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);

  return authService.freshToken().pipe(
    switchMap((token) =>
      send(token).pipe(
        catchError((error: unknown) => {
          // Rejected although it looked valid: this computer's clock is behind, or the server has a
          // new signing key. Once more with a new token; without one, the session is over.
          const rejected = error instanceof HttpErrorResponse && error.status === 401;
          return token && rejected ? authService.renew(token).pipe(switchMap(send)) : throwError(() => error);
        })
      )
    )
  );
};
