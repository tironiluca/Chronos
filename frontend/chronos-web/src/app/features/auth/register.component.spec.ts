import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  const fragment = new BehaviorSubject<string | null>(null);
  let fixture: ComponentFixture<RegisterComponent>;
  let httpMock: HttpTestingController;

  function open(token: string | null): void {
    fragment.next(token);
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { fragment } }]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/organizations/registration').flush({ open: false });
  }

  function answerLookup(token: string, body: unknown, status = 200): void {
    const req = httpMock.expectOne('/api/auth/invitation');
    expect(req.request.body).toEqual({ token });
    req.flush(body as object, { status, statusText: String(status) });
    fixture.detectChanges();
  }

  function type(selector: string, value: string): void {
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  const text = () => fixture.nativeElement.textContent as string;

  afterEach(() => httpMock.verify());

  it('joins the organization the link is for, and signs in', () => {
    open('tok-1');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    answerLookup('tok-1', { organizationName: 'Acme', email: 'bea@example.com' });
    expect(text()).toContain('Join Acme');

    type('input[autocomplete=name]', 'Bea');
    type('input[type=password]', 'SuperSecret1');
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const register = httpMock.expectOne('/api/auth/register');
    expect(register.request.body).toEqual({ invitationToken: 'tok-1', displayName: 'Bea', password: 'SuperSecret1' });
    register.flush('u1');
    const login = httpMock.expectOne('/api/auth/login');
    expect(login.request.body).toEqual({ email: 'bea@example.com', password: 'SuperSecret1' });
    login.flush({ token: 'jwt', expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString() });
    expect(navigate).toHaveBeenCalledWith('/leave');
  });

  it('shows why joining was refused', () => {
    open('tok-1');
    answerLookup('tok-1', { organizationName: 'Acme', email: 'bea@example.com' });

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    httpMock.expectOne('/api/auth/register').flush('Password must be at least 8 characters.', { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('at least 8 characters');
  });

  it('says so when the link is no longer valid, and checks the next one opened in the tab', () => {
    open('used');
    answerLookup('used', 'This invitation is no longer valid.', 400);
    expect(text()).toContain('no longer valid');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();

    fragment.next('fresh');
    answerLookup('fresh', { organizationName: 'Acme', email: 'bea@example.com' });
    expect(text()).toContain('Join Acme');
    expect(text()).not.toContain('no longer valid');
  });

  it('explains how to get in when there is no link, and looks nothing up', () => {
    open(null);

    expect(text()).toContain('You need an invitation link');
  });
});
