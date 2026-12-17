const PKT_TIMEZONE = 'Asia/Karachi';

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const STATUS_STYLES = {
  DRAFT: { label: 'Draft', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  SCHEDULED: { label: 'Scheduled', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  PUBLISHING: { label: 'Publishing', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PUBLISHED: { label: 'Published', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  FAILED: { label: 'Failed', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  PENDING_MANUAL: {
    label: 'Pending Manual',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  CANCELLED: { label: 'Cancelled', badge: 'bg-slate-100 text-slate-500 border-slate-200' },
  PENDING: { label: 'Pending', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  LOCKED: { label: 'Locked', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PROCESSING: { label: 'Processing', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  COMPLETED: { label: 'Completed', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  MANUAL_REQUIRED: {
    label: 'Manual Required',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  CONNECTED: { label: 'Connected', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EXPIRED: { label: 'Expired', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  DISCONNECTED: { label: 'Disconnected', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  ERROR: { label: 'Error', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function formatDateTime(value, timeZone = PKT_TIMEZONE) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(value, timeZone = PKT_TIMEZONE) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getDateKeyInZone(value, timeZone = PKT_TIMEZONE) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}
