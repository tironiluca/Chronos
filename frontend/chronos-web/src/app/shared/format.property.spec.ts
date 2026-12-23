import * as fc from 'fast-check';
import { dayCount, todayIso } from './format';
import { errorMessage } from './http-error';

// Properties that hold for any input, checked with random ones (fast-check prints the failing case
// and its seed).
const day = fc.date({ min: new Date(1990, 0, 1), max: new Date(2090, 0, 1), noInvalidDate: true });

describe('dates, whatever the day', () => {
  it('counts the days of a range, also across clock changes and leap years', () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 0, max: 3000 }), (start, days) => {
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);
        expect(dayCount(todayIso(start), todayIso(end))).toBe(days + 1);
      })
    );
  });
});

describe('error messages, whatever the server answers', () => {
  it('are always text: the body when it is some, else the fallback', () => {
    fc.assert(
      fc.property(fc.anything(), fc.string({ minLength: 1 }), (error, fallback) => {
        const message = errorMessage({ error }, fallback);
        expect(message).toBe(typeof error === 'string' && error !== '' ? error : fallback);
      })
    );
  });
});
