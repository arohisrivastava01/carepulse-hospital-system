export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let variant = 'badge-neutral';

  if (['available', 'completed', 'paid', 'delivered', 'dispensed'].includes(normalized)) {
    variant = 'badge-success';
  } else if (['scheduled', 'maintenance', 'pending payment'].includes(normalized)) {
    variant = 'badge-warning';
  } else if (['occupied', 'admitted', 'cancelled', 'icu'].includes(normalized)) {
    variant = 'badge-danger';
  } else if (['online video', 'in-person', 'discharged'].includes(normalized)) {
    variant = 'badge-info';
  }

  return <span className={`badge ${variant}`}>{status}</span>;
}
