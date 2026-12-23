import { month } from './month';

describe('month', () => {
  it('starts from the local date, also just after midnight', () => {
    expect(month(0, new Date(2026, 7, 1, 0, 30))).toEqual({ from: '2026-08-01', to: '2026-08-31', label: 'August 2026' });
  });

  it('crosses years, and knows how long a month is', () => {
    const december = new Date(2027, 11, 31);

    expect(month(2, december)).toMatchObject({ from: '2028-02-01', to: '2028-02-29' });
    expect(month(-12, december).label).toBe('December 2026');
  });
});
