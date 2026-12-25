const LABEL_OVERRIDES: Record<string, string> = {
  FOLLOW_UP_REQUIRED: 'Follow-up Required',
  SOCIAL_MEDIA: 'Social Media',
  VIDEO_CALL: 'Video Call',
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  UNDER_REVIEW: 'Under Review',
  ON_HOLD: 'On Hold',
};

/** FOLLOW_UP_REQUIRED -> "Follow-up Required" */
export function label(value?: string | null): string {
  if (!value) return '';
  if (LABEL_OVERRIDES[value]) return LABEL_OVERRIDES[value];
  return value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Tailwind classes for a status / priority badge. */
export const BADGE_STYLES: Record<string, string> = {
  // enquiry
  NEW: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  CONTACTED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  FOLLOW_UP_REQUIRED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  // client
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ARCHIVED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  // follow-up / milestone
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  // project / task
  PLANNING: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  UNDER_REVIEW: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  ON_HOLD: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  TODO: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  // priority
  LOW: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  MEDIUM: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  HIGH: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  CRITICAL: 'bg-red-50 text-red-700 ring-red-600/20',
  // misc
  ADMIN: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  EMPLOYEE: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  OVERDUE: 'bg-red-50 text-red-700 ring-red-600/20',
};

/** Chart colours per status (kept in sync with the badges). */
export const CHART_COLORS: Record<string, string> = {
  NEW: '#3b82f6',
  CONTACTED: '#6366f1',
  FOLLOW_UP_REQUIRED: '#f59e0b',
  CONFIRMED: '#10b981',
  REJECTED: '#ef4444',
  PLANNING: '#94a3b8',
  IN_PROGRESS: '#3b82f6',
  UNDER_REVIEW: '#a855f7',
  COMPLETED: '#10b981',
  ON_HOLD: '#f97316',
};

/**
 * Date-only fields (deadlines, due dates, start dates) are stored as midnight UTC. Reading them in the browser's local
 * time zone would show the previous day for users west of UTC, so exact-midnight-UTC values are read as UTC.
 */
const isUtcMidnight = (d: Date) => d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', ...(isUtcMidnight(d) ? { timeZone: 'UTC' } : {}) });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** ISO string -> value for <input type="date"> (local date) */
export function toDateInput(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  if (isUtcMidnight(d)) return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today's date for <input type="date"> */
export const todayInput = () => toDateInput(new Date().toISOString());

export function formatCurrency(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (isNaN(n)) return '—';
  return n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toUpperCase() : 'FILE';
}

/** Whole days until a date (negative = past). */
export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const diff = new Date(value).getTime() - Date.now();
  return Math.ceil(diff / 86400000);
}

export const ENQUIRY_STATUSES = ['NEW', 'CONTACTED', 'FOLLOW_UP_REQUIRED', 'CONFIRMED', 'REJECTED'] as const;
export const ENQUIRY_SOURCES = ['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'EMAIL', 'PHONE', 'OTHER'] as const;
export const FOLLOWUP_STATUSES = ['PENDING', 'COMPLETED', 'CANCELLED'] as const;
export const COMM_METHODS = ['PHONE', 'EMAIL', 'MEETING', 'VIDEO_CALL', 'MESSAGE', 'OTHER'] as const;
export const PROJECT_STATUSES = ['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD'] as const;
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export const MILESTONE_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED'] as const;
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'COMPLETED'] as const;

export const options = (values: readonly string[]) => values.map((v) => ({ value: v, label: label(v) }));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (v: string) => EMAIL_RE.test(v.trim());

/** ISO string -> value for <input type="datetime-local"> (local time) */
export function toDateTimeInput(value?: string | null): string {
  const d = value ? new Date(value) : new Date();
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date-only <input> value -> ISO timestamp at local midday (avoids off-by-one timezone shifts). */
export const dateInputToIso = (v: string) => (v ? new Date(`${v}T12:00:00`).toISOString() : null);
