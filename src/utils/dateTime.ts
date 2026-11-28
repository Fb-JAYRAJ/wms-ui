import type { PalletUserRef } from '../api/types';

const kolkataDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const kolkataShortDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
});

export function formatKolkataDateTime(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return `${kolkataDateTimeFormatter.format(date)} IST`;
}

export function formatKolkataShortDate(dateValue: string | null | undefined): string {
  if (!dateValue) {
    return '—';
  }
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
    ? `${dateValue}T00:00:00+05:30`
    : dateValue;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }
  return kolkataShortDateFormatter.format(date);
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
