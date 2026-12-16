import { useEffect, useId, useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { PharmacyOrder } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadReceiptPdf } from '../utils/pdf';

interface ReceiptDocModalProps {
  order: PharmacyOrder | null;
  onClose: () => void;
}

export function ReceiptDocModal({ order, onClose }: ReceiptDocModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (order && !dialog.open) {
      dialog.showModal();
    } else if (!order && dialog.open) {
      dialog.close();
    }
  }, [order]);

  const handlePrint = () => {
    document.body.classList.add('printing-modal');
    const cleanup = () => {
      document.body.classList.remove('printing-modal');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1000);
  };

  if (!order) return null;

  return (
    <dialog
      ref={dialogRef}
      className="cp-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-head no-print">
        <h1 id={titleId}>Payment Receipt — {order.receipt_number}</h1>
        <div className="row-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadReceiptPdf(order)}>
            <Download size={15} aria-hidden="true" />
            Download PDF
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
            <Printer size={15} aria-hidden="true" />
            Print Receipt
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close receipt" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="dialog-body">
        <article className="print-document">
          <div className="doc-letterhead">
            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f766e' }}>
                CAREPULSE PHARMACY &amp; DISPENSARY
              </div>
              <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                CarePulse Hospital Campus • GSTIN: 29AABCC1234F1Z5
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.85rem' }}>
              <div>
                <strong>Receipt No:</strong> <span className="mono">{order.receipt_number}</span>
              </div>
              <div>
                <strong>Order ID:</strong> <span className="mono">{order.order_code}</span>
              </div>
              <div>
                <strong>Paid On:</strong> {formatDateTime(order.paid_at)}
              </div>
            </div>
          </div>

          <div className="grid-2 doc-section" style={{ gap: '0.9rem' }}>
            <div className="kv-item">
              <h2>Billed To</h2>
              <div style={{ fontSize: '0.9rem' }}>
                <strong>{order.patient_name}</strong> (<span className="mono">{order.patient_mrn}</span>)
                <br />
                Phone: {order.patient_phone}
                <br />
                Delivery Address: {order.delivery_address}
              </div>
            </div>

            <div className="kv-item">
              <h2>Transaction Details</h2>
              <div style={{ fontSize: '0.9rem' }}>
                Transaction ID: <span className="mono">{order.transaction_id}</span>
                <br />
                Payment Mode: <strong>{order.payment_mode}</strong> ({order.payment_details})
                <br />
                Consultation Ref: {order.consultation_code || 'Direct Pharmacy Order'}
              </div>
            </div>
          </div>

          <div className="doc-section">
            <h2>Itemized Medicines</h2>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Medicine</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Unit Price</th>
                    <th scope="col">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{item.medicine_name}</strong>
                        {item.strength ? (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {item.form} • {item.strength}
                          </div>
                        ) : null}
                      </td>
                      <td>{item.quantity}</td>
                      <td>{formatCurrency(item.unit_price)}</td>
                      <td>
                        <strong>{formatCurrency(item.line_total)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'right', fontWeight: 700, padding: '0.85rem' }}>
                      Total Paid
                    </td>
                    <td style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f766e', padding: '0.85rem' }}>
                      {formatCurrency(order.amount_paid)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="alert alert-success" style={{ marginTop: '1rem' }}>
            <strong>Payment Verified:</strong> Transaction <span className="mono">{order.transaction_id}</span> settled
            via {order.payment_mode}. Order status: <strong>{order.status}</strong>.
          </div>
        </article>
      </div>

      <div className="dialog-foot no-print">
        <button type="button" className="btn btn-secondary" autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
