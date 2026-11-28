import type { PalletUserRef } from '../api/types';

const kolkataFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

export function formatKolkataDateTime(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return `${kolkataFormatter.format(date)} IST`;
}

export function formatUserRef(user: PalletUserRef | string | null | undefined): string {
  if (!user) {
    return '—';
  }
  if (typeof user === 'string') {
    return user || '—';
  }
  return user.username || '—';
}
