export interface Month {
  from: string; // ISO date, the first day
  to: string; // ISO date, the last day
  label: string;
}

// The month `offset` months from the current one. Its bounds are worked out in UTC, but which month is
// the current one comes from the user's local date.
export function month(offset: number, now = new Date()): Month {
  const first = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  return {
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
    label: first.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  };
}
