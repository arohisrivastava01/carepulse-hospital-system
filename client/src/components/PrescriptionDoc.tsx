import { useEffect, useId, useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { Consultation } from '../types';
import { formatDateOnly, formatDateTime } from '../utils/format';
import { downloadPrescriptionPdf } from '../utils/pdf';

interface PrescriptionDocProps {
  consultation: Consultation | null;
  onClose: () => void;
}

export function PrescriptionDocModal({ consultation, onClose }: PrescriptionDocProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (consultation && !dialog.open) {
      dialog.showModal();
    } else if (!consultation && dialog.open) {
      dialog.close();
    }
  }, [consultation]);

  const handlePrint = () => {
    document.body.classList.add('printing-modal');
    const cleanup = () => {
      document.body.classList.remove('printing-modal');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback cleanup in case afterprint does not fire in headless environments
    window.setTimeout(cleanup, 1000);
  };

  if (!consultation) return null;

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
        <h1 id={titleId}>Consultation &amp; Prescription — {consultation.consultation_code}</h1>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => downloadPrescriptionPdf(consultation)}
          >
            <Download size={15} aria-hidden="true" />
            Download PDF
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
            <Printer size={15} aria-hidden="true" />
            Print Document
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close document" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="dialog-body">
        <article className="print-document">
          <div className="doc-letterhead">
            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f766e' }}>
                CAREPULSE MULTI-SPECIALTY HOSPITAL
              </div>
              <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                100 Health Avenue, Indiranagar, Bengaluru 560038 • +91-80-4000-2200
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.85rem' }}>
              <div>
                <strong>Consultation ID:</strong> <span className="mono">{consultation.consultation_code}</span>
              </div>
              <div>
                <strong>Date:</strong> {formatDateTime(consultation.scheduled_at)}
              </div>
              <div>
                <strong>Mode:</strong> {consultation.consultation_type}
              </div>
            </div>
          </div>

          <div className="grid-2 doc-section" style={{ gap: '0.9rem' }}>
            <div className="kv-item">
              <h2>Patient Information</h2>
              <div style={{ fontSize: '0.9rem' }}>
                <strong>{consultation.patient_name}</strong> (<span className="mono">{consultation.patient_mrn}</span>)
                <br />
                Age/Gender: {consultation.patient_age} yrs / {consultation.patient_gender} • Blood:{' '}
                <strong>{consultation.patient_blood_group}</strong>
                <br />
                Phone: {consultation.patient_phone}
                <br />
                Allergies: <strong>{consultation.patient_allergies || 'None reported'}</strong>
              </div>
            </div>

            <div className="kv-item">
              <h2>Consulting Physician</h2>
              <div style={{ fontSize: '0.9rem' }}>
                <strong>{consultation.doctor_name}</strong>
                <br />
                {consultation.doctor_specialty}
                {consultation.doctor_department ? ` • ${consultation.doctor_department}` : ''}
                <br />
                {consultation.doctor_qualification || 'MD'}
                <br />
                Reg. No: <span className="mono">{consultation.doctor_license || 'MCI Verified'}</span>
              </div>
            </div>
          </div>

          <div className="doc-section">
            <h2>Clinical Assessment &amp; Notes</h2>
            <div className="kv-item" style={{ background: '#fff' }}>
              <p style={{ marginBottom: '0.45rem' }}>
                <strong>Chief Complaint:</strong> {consultation.chief_complaint}
              </p>
              <p style={{ marginBottom: '0.45rem' }}>
                <strong>Diagnosis:</strong> {consultation.diagnosis || 'Pending clinical evaluation'}
              </p>
              <p style={{ marginBottom: '0.45rem' }}>
                <strong>Doctor Notes:</strong> {consultation.doctor_notes || '—'}
              </p>
              <p style={{ marginBottom: '0.45rem' }}>
                <strong>Medical Advice:</strong> {consultation.advice || '—'}
              </p>
              <p style={{ marginBottom: 0 }}>
                <strong>Follow-up Date:</strong>{' '}
                {consultation.follow_up_date ? formatDateOnly(consultation.follow_up_date) : 'As advised'}
              </p>
            </div>
          </div>

          <div className="doc-section">
            <h2>Rx — Prescribed Medicines</h2>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Medicine</th>
                    <th scope="col">Dosage</th>
                    <th scope="col">Frequency</th>
                    <th scope="col">Duration</th>
                    <th scope="col">Instructions</th>
                  </tr>
                </thead>
                <tbody>
                  {consultation.prescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No medicines prescribed in this consultation.
                      </td>
                    </tr>
                  ) : (
                    consultation.prescriptions.map((rx, index) => (
                      <tr key={rx.id}>
                        <td>{index + 1}</td>
                        <td>
                          <strong>{rx.medicine_name}</strong>
                          {rx.generic_name ? (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{rx.generic_name}</div>
                          ) : null}
                        </td>
                        <td>{rx.dosage}</td>
                        <td>{rx.frequency}</td>
                        <td>{rx.duration}</td>
                        <td>{rx.instructions || 'Take as directed'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div
            style={{
              marginTop: '1.75rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.82rem',
              color: 'var(--text-secondary)',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span>
              Digitally signed by <strong>{consultation.doctor_name}</strong>
            </span>
            <span>Valid for CarePulse Online &amp; Hospital Dispensary</span>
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
