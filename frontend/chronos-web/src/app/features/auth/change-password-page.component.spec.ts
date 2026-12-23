import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ChangePasswordPageComponent } from './change-password-page.component';

describe('ChangePasswordPageComponent', () => {
  let fixture: ComponentFixture<ChangePasswordPageComponent>;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ChangePasswordPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChangePasswordPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  const passwordInputs = () => [...fixture.nativeElement.querySelectorAll('input[type=password]')] as HTMLInputElement[];
  const text = (selector: string) => fixture.nativeElement.querySelector(selector)?.textContent.trim() ?? null;

  function submit(...values: [current: string, next: string, repeated: string]): void {
    passwordInputs().forEach((input, i) => {
      input.value = values[i];
      input.dispatchEvent(new Event('input'));
    });
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('sends the change, says so and clears the form', () => {
    submit('old-password', 'new-password', 'new-password');

    const req = httpMock.expectOne('/api/auth/change-password');
    expect(req.request.body).toEqual({ currentPassword: 'old-password', newPassword: 'new-password' });
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(text('.success')).toBe('Your password is changed.');
    expect(passwordInputs().map((input) => input.value)).toEqual(['', '', '']);
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(false);
  });

  it.each([
    ['', 'new-password', 'new-password', 'Enter your current password.'],
    ['old-password', 'short', 'short', 'The new password needs at least 8 characters.'],
    ['old-password', 'old-password', 'old-password', 'The new password must be different from the current one.'],
    ['old-password', 'new-password', 'new-passwrod', 'The new password is not the same in both fields.']
  ])('asks nothing of the API for %p, %p, %p', (current, next, repeated, message) => {
    submit(current, next, repeated);

    expect(text('.error')).toBe(message);
  });

  it('shows why the API refused, and keeps what was typed', () => {
    submit('wrong-password', 'new-password', 'new-password');
    httpMock.expectOne('/api/auth/change-password').flush('Current password is incorrect.', { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(text('.error')).toBe('Current password is incorrect.');
    expect(text('.success')).toBeNull();
    expect(passwordInputs()[1].value).toBe('new-password');
  });
});
