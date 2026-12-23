import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => httpMock.verify());

  function create(open = true) {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/organizations/registration').flush({ open });
    return fixture;
  }

  it.each([true, false])('offers to register an organization only where that is possible (%s)', async (open) => {
    const fixture = create(open);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(!!fixture.nativeElement.querySelector('a[href="/register-organization"]')).toBe(open);
  });

  it('logs in and navigates to /leave on success', () => {
    const fixture = create();
    const navigateSpy = jest.spyOn(router, 'navigateByUrl');

    const instance = fixture.componentInstance as unknown as {
      email: { set(v: string): void };
      password: { set(v: string): void };
    };
    instance.email.set('luca@example.com');
    instance.password.set('secret');

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ email: 'luca@example.com', password: 'secret' });
    req.flush({
      userId: 'u1',
      organizationId: 'org-1',
      email: 'luca@example.com',
      displayName: 'Luca',
      role: 'Employee',
      token: 'jwt',
      expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString()
    });

    expect(navigateSpy).toHaveBeenCalledWith('/leave');
  });

  it('shows an error message on invalid credentials', () => {
    const fixture = create();

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne('/api/auth/login');
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('Invalid email or password.');
  });

  it("doesn't blame the credentials when the API is down", () => {
    const fixture = create();

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    httpMock.expectOne('/api/auth/login').flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('Could not log in.');
  });
});
