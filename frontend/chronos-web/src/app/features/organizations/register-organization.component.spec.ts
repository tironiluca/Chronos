import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RegisterOrganizationComponent } from './register-organization.component';

describe('RegisterOrganizationComponent', () => {
  let httpMock: HttpTestingController;
  let fixture: ComponentFixture<RegisterOrganizationComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RegisterOrganizationComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RegisterOrganizationComponent);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  function submit(...values: string[]): void {
    (fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>).forEach((input, i) => {
      input.value = values[i] ?? '';
      input.dispatchEvent(new Event('input'));
    });
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
  }

  it('creates the organization with its first Admin and signs them in to invite the others', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    submit('Acme Corp', 'ACME', 'Ada', 'ada@example.com', 'SuperSecret1');

    const req = httpMock.expectOne('/api/organizations');
    expect(req.request.body).toEqual({ name: 'Acme Corp', code: 'ACME', displayName: 'Ada', email: 'ada@example.com', password: 'SuperSecret1' });
    req.flush('org-1');
    httpMock.expectOne('/api/auth/login').flush({ token: 'jwt', expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString() });
    expect(navigate).toHaveBeenCalledWith('/invitations');
  });

  it('shows an error message when registration fails', () => {
    submit();

    httpMock.expectOne('/api/organizations').flush('Organization code already in use.', { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('Organization code already in use.');
  });
});
