import { HttpErrorResponse } from '@angular/common/http';
import { errorMessage } from './http-error';

describe('errorMessage', () => {
  it("uses the API's message when the response carries one", () => {
    const error = new HttpErrorResponse({ status: 400, error: "Project code 'L3U' is already registered." });

    expect(errorMessage(error, 'Could not create project.')).toBe("Project code 'L3U' is already registered.");
  });

  it.each([
    ['a network failure', new ProgressEvent('error')],
    ['an empty body', null],
    ['an empty string', '']
  ])('falls back on %s', (_name, body) => {
    const error = new HttpErrorResponse({ status: 0, error: body });

    expect(errorMessage(error, 'Could not create project.')).toBe('Could not create project.');
  });
});
