import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const session = {
  userId: 'u1',
  organizationId: 'org-1',
  email: 'ada@example.com',
  displayName: 'Ada',
  role: 'Employee',
  token: 'jwt-token',
  expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString()
};

describe('authInterceptor', () => {
  const navigateByUrl = jest.fn();
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(() => {
    navigateByUrl.mockReset();
    localStorage.setItem('chronos.session', JSON.stringify(session));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigateByUrl } }
      ]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function getProjects(): { error?: HttpErrorResponse } {
    const outcome: { error?: HttpErrorResponse } = {};
    http.get('/api/projects').subscribe({ error: (error) => (outcome.error = error) });
    return outcome;
  }

  it.each(['/api/projects', '/api/auth/change-password'])('attaches the token to %s', (url) => {
    http.post(url, {}).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    req.flush(null);
  });

  it.each(['/api/auth/login', '/api/auth/invitation', '/api/auth/register'])('sends %s without the token', (url) => {
    http.post(url, {}).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(null);
  });

  it('ends the session once when the API rejects the token, and still reports the error', () => {
    const first = getProjects();
    const second = getProjects();

    httpMock.match('/api/projects').forEach((req) => req.flush(null, { status: 401, statusText: 'Unauthorized' }));

    expect(authService.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('chronos.session')).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
    expect([first.error?.status, second.error?.status]).toEqual([401, 401]);
  });

  it('keeps the session on any other failure, including a wrong password', () => {
    const outcome = getProjects();
    httpMock.expectOne('/api/projects').flush(null, { status: 403, statusText: 'Forbidden' });
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/auth/login').flush('Invalid email or password.', { status: 401, statusText: 'Unauthorized' });

    expect(outcome.error?.status).toBe(403);
    expect(authService.isAuthenticated()).toBe(true);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
