import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Consultation, PharmacyOrder } from '../types';
import { formatDateOnly, formatDateTime, formatPdfCurrency } from './format';

export function downloadPrescriptionPdf(consultation: Consultation): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Hospital Header
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('CAREPULSE MULTI-SPECIALTY HOSPITAL', 40, 32);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('100 Health Avenue, Indiranagar, Bengaluru 560038  |  +91-80-4000-2200  |  carepulse.org', 40, 50);
  doc.text(`Ref: ${consultation.consultation_code}`, pageWidth - 40, 32, { align: 'right' });
  doc.text(`Date: ${formatDateTime(consultation.scheduled_at)}`, pageWidth - 40, 50, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('CLINICAL CONSULTATION & DIGITAL PRESCRIPTION', 40, 100);

  // Patient & Doctor details box
  autoTable(doc, {
    startY: 112,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 6 },
    headStyles: { fillColor: [240, 253, 250], textColor: [15, 118, 110], fontStyle: 'bold' },
    head: [['Patient Information', 'Consulting Physician']],
    body: [
      [
        `Name: ${consultation.patient_name}\nMRN: ${consultation.patient_mrn}  |  Age/Gender: ${consultation.patient_age} yrs / ${consultation.patient_gender}\nBlood Group: ${consultation.patient_blood_group}  |  Phone: ${consultation.patient_phone}\nAllergies: ${consultation.patient_allergies || 'None reported'}`,
        `Doctor: ${consultation.doctor_name}\nSpecialty: ${consultation.doctor_specialty}${consultation.doctor_department ? ` (${consultation.doctor_department})` : ''}\nQualification: ${consultation.doctor_qualification || 'MD'}\nReg. No: ${consultation.doctor_license || 'MCI Registered'}\nMode: ${consultation.consultation_type}`,
      ],
    ],
  });

  const afterHeaderY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

  // Clinical Assessment
  autoTable(doc, {
    startY: afterHeaderY,
    theme: 'plain',
    styles: { fontSize: 9.5, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 120, textColor: [15, 118, 110] } },
    body: [
      ['Chief Complaint:', consultation.chief_complaint || '—'],
      ['Diagnosis:', consultation.diagnosis || 'Pending clinical review'],
      ['Clinical Notes:', consultation.doctor_notes || '—'],
      ['Advice / Plan:', consultation.advice || '—'],
      ['Follow-up Date:', consultation.follow_up_date ? formatDateOnly(consultation.follow_up_date) : 'As needed'],
    ],
  });

  const afterNotesY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 118, 110);
  doc.text('Rx — Prescribed Medications', 40, afterNotesY);

  const rxRows =
    consultation.prescriptions.length > 0
      ? consultation.prescriptions.map((rx, idx) => [
          String(idx + 1),
          rx.medicine_name + (rx.generic_name ? `\n(${rx.generic_name})` : ''),
          rx.dosage,
          rx.frequency,
          rx.duration,
          rx.instructions || 'Take as directed',
        ])
      : [['—', 'No medicines prescribed during this consultation.', '—', '—', '—', '—']];

  autoTable(doc, {
    startY: afterNotesY + 8,
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255] },
    head: [['#', 'Medicine', 'Dosage', 'Frequency', 'Duration', 'Instructions']],
    body: rxRows,
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 34;
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Digitally Signed by ${consultation.doctor_name} (${consultation.doctor_license || 'CarePulse Verified'})`, 40, finalY);
  doc.text('This is a computer-generated hospital prescription valid at CarePulse Pharmacy.', 40, finalY + 16);

  doc.save(`${consultation.consultation_code}-prescription.pdf`);
}

export function downloadReceiptPdf(order: PharmacyOrder): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('CAREPULSE PHARMACY & BILLING', 40, 32);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Licensed Hospital Dispensary  |  GSTIN: 29AABCC1234F1Z5  |  carepulse.org/pharmacy', 40, 50);
  doc.text(`Receipt: ${order.receipt_number}`, pageWidth - 40, 32, { align: 'right' });
  doc.text(`Paid: ${formatDateTime(order.paid_at)}`, pageWidth - 40, 50, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('OFFICIAL PHARMACY PAYMENT RECEIPT', 40, 102);

  autoTable(doc, {
    startY: 114,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 6 },
    headStyles: { fillColor: [240, 253, 250], textColor: [15, 118, 110] },
    head: [['Billed To (Patient)', 'Payment & Order Metadata']],
    body: [
      [
        `Name: ${order.patient_name}\nMRN: ${order.patient_mrn}\nPhone: ${order.patient_phone}\nDelivery Address: ${order.delivery_address}`,
        `Order ID: ${order.order_code}\nReceipt No: ${order.receipt_number}\nTransaction ID: ${order.transaction_id}\nPayment Mode: ${order.payment_mode} (${order.payment_details})\nConsultation Ref: ${order.consultation_code || 'Direct Pharmacy Order'}`,
      ],
    ],
  });

  const afterMetaY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

  autoTable(doc, {
    startY: afterMetaY,
    theme: 'striped',
    styles: { fontSize: 9.5, cellPadding: 6 },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255] },
    head: [['#', 'Medicine / Item', 'Qty', 'Unit Price', 'Line Total']],
    body: order.items.map((item, i) => [
      String(i + 1),
      item.medicine_name + (item.strength ? ` (${item.strength})` : ''),
      String(item.quantity),
      formatPdfCurrency(item.unit_price),
      formatPdfCurrency(item.line_total),
    ]),
    foot: [['', '', '', 'TOTAL PAID', formatPdfCurrency(order.amount_paid)]],
    footStyles: { fillColor: [240, 253, 250], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 30;
  doc.setFontSize(9.5);
  doc.setTextColor(22, 101, 52);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT STATUS: PAID & VERIFIED', 40, finalY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Thank you for choosing CarePulse Hospital Pharmacy. Retain this receipt for insurance/reimbursement.', 40, finalY + 16);

  doc.save(`${order.receipt_number}.pdf`);
}
