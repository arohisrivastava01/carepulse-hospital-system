export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export function formatPdfCurrency(amount: number): string {
  return `INR ${(Number(amount) || 0).toFixed(2)}`;
}

export function getDefaultBookingDateTime(now = new Date()): string {
  const appointment = new Date(now);
  appointment.setDate(appointment.getDate() + 1);
  appointment.setHours(11, 0, 0, 0);

  const localDateTime = new Date(appointment.getTime() - appointment.getTimezoneOffset() * 60_000);
  return localDateTime.toISOString().slice(0, 16);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
  }).format(d);
}
