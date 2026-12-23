import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

const activeSession = {
  userId: 'u1',
  organizationId: 'org-1',
  email: 'luca@example.com',
  displayName: 'Luca',
  role: 'Approver',
  token: 'jwt-token',
  expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString()
};

describe('AuthService', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  // The first injection reads the stored session.
  function signedIn(overrides: Partial<typeof activeSession> = {}): AuthService {
    localStorage.setItem('chronos.session', JSON.stringify({ ...activeSession, ...overrides }));
    return TestBed.inject(AuthService);
  }

  it('is not authenticated before login', () => {
    const service = TestBed.inject(AuthService);

    expect(service.isAuthenticated()).toBe(false);
  });

  it('becomes authenticated after a successful login and persists the session', () => {
    const service = TestBed.inject(AuthService);

    service.login({ email: 'luca@example.com', password: 'secret' }).subscribe();
    httpMock.expectOne('/api/auth/login').flush(activeSession);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.hasRole('Approver', 'Admin')).toBe(true);
    expect(JSON.parse(localStorage.getItem('chronos.session')!).token).toBe('jwt-token');
  });

  it('keeps an expired stored session: its next request renews the token', () => {
    const service = signedIn({ expiresAtUtc: new Date(Date.now() - 1000).toISOString() });

    expect(service.isAuthenticated()).toBe(true);
  });

  it('enters with a new account, or leaves it at the login page if that fails', () => {
    const service = TestBed.inject(AuthService);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    service.enter({ email: 'luca@example.com', password: 'secret' }, '/invitations');
    httpMock.expectOne('/api/auth/login').flush(null, { status: 500, statusText: 'Server Error' });
    service.enter({ email: 'luca@example.com', password: 'secret' }, '/invitations');
    httpMock.expectOne('/api/auth/login').flush(activeSession);

    expect(navigate.mock.calls).toEqual([['/login'], ['/invitations']]);
    expect(service.isAuthenticated()).toBe(true);
  });

  it('logs out here at once, and on the server even if this tab does not hear back', () => {
    const service = signedIn();

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('chronos.session')).toBeNull();
    httpMock.expectOne('/api/auth/logout').error(new ProgressEvent('error'));
  });

  describe('renewing the token', () => {
    const renewed = { ...activeSession, token: 'new-token', role: 'Admin' };

    it('leaves a good token alone', () => {
      const tokens: unknown[] = [];

      signedIn().freshToken().subscribe((token) => tokens.push(token));

      expect(tokens).toEqual(['jwt-token']);
    });

    it('replaces one that is about to expire, once for everyone who asks, and takes over the new role', () => {
      const service = signedIn({ expiresAtUtc: new Date(Date.now() + 10_000).toISOString() });
      const tokens: unknown[] = [];

      service.freshToken().subscribe((token) => tokens.push(token));
      service.freshToken().subscribe((token) => tokens.push(token));
      httpMock.expectOne('/api/auth/refresh').flush(renewed);

      expect(tokens).toEqual(['new-token', 'new-token']);
      expect(service.role()).toBe('Admin');
      expect(JSON.parse(localStorage.getItem('chronos.session')!).token).toBe('new-token');
    });

    it('ends the session when the server has ended it', () => {
      const service = signedIn();
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      service.renew('jwt-token').subscribe({ error: () => undefined });
      httpMock.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(service.isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith('/login');
    });

    it('keeps the session when the server cannot be reached, and tries again next time', () => {
      const service = signedIn();

      service.renew('jwt-token').subscribe({ error: () => undefined });
      httpMock.expectOne('/api/auth/refresh').flush(null, { status: 503, statusText: 'Unavailable' });
      expect(service.isAuthenticated()).toBe(true);

      service.renew('jwt-token').subscribe();
      httpMock.expectOne('/api/auth/refresh').flush(renewed);
      expect(service.token()).toBe('new-token');
    });

    it('does not bring back a session that logged out in the meantime', () => {
      const service = signedIn();
      const tokens: unknown[] = [];

      service.renew('jwt-token').subscribe((token) => tokens.push(token));
      service.logout();
      httpMock.expectOne('/api/auth/logout').flush(null);
      httpMock.expectOne('/api/auth/refresh').flush(renewed);

      expect(service.isAuthenticated()).toBe(false);
      expect(tokens).toEqual([null]);
    });
  });

  describe('what another tab does', () => {
    function inAnotherTab(session: object | null): void {
      if (session) localStorage.setItem('chronos.session', JSON.stringify(session));
      else localStorage.removeItem('chronos.session');
      window.dispatchEvent(new StorageEvent('storage', { key: 'chronos.session' }));
    }

    it('takes over its new token without going anywhere', () => {
      const service = signedIn();
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      inAnotherTab({ ...activeSession, token: 'new-token' });

      expect(service.token()).toBe('new-token');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('logs out with it', () => {
      const service = signedIn();
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      inAnotherTab(null);

      expect(service.isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith('/login', { skipLocationChange: false });
    });

    it('starts over as the person it signed in', async () => {
      const service = signedIn();
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      inAnotherTab({ ...activeSession, userId: 'u2' });
      await Promise.resolve();

      expect(service.userId()).toBe('u2');
      expect(navigate.mock.calls).toEqual([['/login', { skipLocationChange: true }], ['/leave']]);
    });

    it('leaves a tab alone where nobody is signed in, which may be joining by invitation', () => {
      const service = TestBed.inject(AuthService);
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      inAnotherTab(activeSession);

      expect(service.isAuthenticated()).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
