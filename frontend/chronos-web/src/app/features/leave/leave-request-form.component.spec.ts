import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { LeaveRequestFormComponent } from './leave-request-form.component';

describe('LeaveRequestFormComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LeaveRequestFormComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function setDates(fixture: ComponentFixture<LeaveRequestFormComponent>, start: string, end: string): void {
    const [startInput, endInput] = fixture.nativeElement.querySelectorAll('input[type="date"]');
    startInput.value = start;
    startInput.dispatchEvent(new Event('input'));
    endInput.value = end;
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges(); // as the browser would between typing and submitting
  }

  it('submits only type/startDate/endDate and emits the created id', () => {
    const fixture = TestBed.createComponent(LeaveRequestFormComponent);
    fixture.detectChanges();

    setDates(fixture, '2026-08-10', '2026-08-17');

    let emittedId: string | undefined;
    fixture.componentInstance.created.subscribe((id) => (emittedId = id));

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne('/api/leave-requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      type: 'Vacation',
      startDate: '2026-08-10',
      endDate: '2026-08-17'
    });

    req.flush('generated-id');

    expect(emittedId).toBe('generated-id');

    fixture.detectChanges();
    const values = [...fixture.nativeElement.querySelectorAll('input[type="date"]')].map((input) => input.value);
    expect(values).toEqual(['', '']); // so a second click can't file the same request twice
  });

  it.each([
    ['missing dates', '', '', 'Start and end date are required.'],
    ['an end before the start', '2026-08-17', '2026-08-10', 'End date cannot precede start date.']
  ])('rejects %s without calling the API', (_name, start, end, message) => {
    const fixture = TestBed.createComponent(LeaveRequestFormComponent);
    fixture.detectChanges();
    setDates(fixture, start, end);

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone('/api/leave-requests');
    expect(fixture.nativeElement.querySelector('.error').textContent).toContain(message);
  });

  it('surfaces the server error and keeps the form usable', () => {
    const fixture = TestBed.createComponent(LeaveRequestFormComponent);
    fixture.detectChanges();
    setDates(fixture, '2026-08-10', '2026-08-17');

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne('/api/leave-requests');
    req.flush('Requester was not found.', { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain('Requester was not found.');
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
  });
});
