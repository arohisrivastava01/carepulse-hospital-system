import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { getOrdersWithItemsAndReceipts } from '../db/queries.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/medicines', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (q) {
    const like = `%${q}%`;
    const medicines = db
      .prepare(
        `SELECT * FROM medicines
         WHERE name LIKE ? OR generic_name LIKE ? OR category LIKE ? OR sku LIKE ?
         ORDER BY name ASC`
      )
      .all(like, like, like, like);
    res.json({ medicines });
    return;
  }

  const medicines = db.prepare('SELECT * FROM medicines ORDER BY category ASC, name ASC').all();
  res.json({ medicines });
});

router.post('/orders', requireRole('patient'), (req, res) => {
  const patientId = req.auth!.patientId!;
  const { consultationId, items, paymentMode, paymentDetails, deliveryAddress } = req.body ?? {};

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Select at least one medicine to order.' });
    return;
  }

  const validModes = ['UPI', 'Card', 'Net Banking'] as const;
  if (!validModes.includes(paymentMode)) {
    res.status(400).json({ error: 'Select a valid payment mode (UPI, Card, or Net Banking).' });
    return;
  }

  const normalizedPaymentDetails = typeof paymentDetails === 'string' ? paymentDetails.trim() : '';
  if (!normalizedPaymentDetails || normalizedPaymentDetails.length < 3) {
    res.status(400).json({ error: 'Provide valid payment details for the selected payment mode.' });
    return;
  }

  if (
    paymentMode === 'UPI' &&
    !/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(normalizedPaymentDetails)
  ) {
    res.status(400).json({ error: 'Enter a valid UPI ID (for example, name@bank).' });
    return;
  }

  if (paymentMode === 'Card' && !/^Card ending \d{4}$/.test(normalizedPaymentDetails)) {
    res.status(400).json({ error: 'Only a masked card reference may be submitted.' });
    return;
  }

  const db = getDb();
  const patient = db.prepare('SELECT address FROM patients WHERE id = ?').get(patientId) as
    | { address: string }
    | undefined;
  const resolvedAddress =
    deliveryAddress && String(deliveryAddress).trim() ? String(deliveryAddress).trim() : patient?.address || '';

  if (!resolvedAddress) {
    res.status(400).json({ error: 'Delivery address is required.' });
    return;
  }

  if (consultationId) {
    const ownsConsultation = db
      .prepare('SELECT id FROM consultations WHERE id = ? AND patient_id = ?')
      .get(Number(consultationId), patientId);
    if (!ownsConsultation) {
      res.status(403).json({ error: 'Invalid consultation reference for this patient.' });
      return;
    }
  }

  db.exec('BEGIN');
  try {
    let totalAmount = 0;
    const preparedItems: {
      prescriptionId: number | null;
      medicineId: number;
      medicineName: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }[] = [];

    for (const rawItem of items) {
      const qty = Number(rawItem.quantity);
      if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Quantity must be a whole number between 1 and 50.' });
        return;
      }

      let medicineId = rawItem.medicineId ? Number(rawItem.medicineId) : null;
      const prescriptionId =
        rawItem.prescriptionId === undefined || rawItem.prescriptionId === null || rawItem.prescriptionId === ''
          ? null
          : Number(rawItem.prescriptionId);

      if (prescriptionId !== null) {
        if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'Invalid prescription reference.' });
          return;
        }

        const rx = db
          .prepare(
            `SELECT p.medicine_id, c.patient_id, c.id AS consultation_id
             FROM prescriptions p
             JOIN consultations c ON c.id = p.consultation_id
             WHERE p.id = ?`
          )
          .get(prescriptionId) as
          | { medicine_id: number | null; patient_id: number; consultation_id: number }
          | undefined;
        if (
          !rx ||
          rx.patient_id !== patientId ||
          (consultationId && rx.consultation_id !== Number(consultationId))
        ) {
          db.exec('ROLLBACK');
          res.status(403).json({ error: 'Prescription does not belong to this patient or consultation.' });
          return;
        }

        if (medicineId && medicineId !== rx.medicine_id) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'The selected medicine does not match the prescription.' });
          return;
        }
        medicineId = rx.medicine_id;
      }

      if (!medicineId) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Only pharmacy-linked medicines can be ordered online.' });
        return;
      }

      const med = db
        .prepare('SELECT id, name, unit_price, stock_qty FROM medicines WHERE id = ?')
        .get(medicineId) as { id: number; name: string; unit_price: number; stock_qty: number } | undefined;

      if (!med) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: `Medicine ID ${medicineId} not found in pharmacy inventory.` });
        return;
      }

      if (med.stock_qty < qty) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Insufficient stock for ${med.name}. Available: ${med.stock_qty}.` });
        return;
      }

      const lineTotal = Number((med.unit_price * qty).toFixed(2));
      totalAmount = Number((totalAmount + lineTotal).toFixed(2));

      preparedItems.push({
        prescriptionId,
        medicineId: med.id,
        medicineName: med.name,
        quantity: qty,
        unitPrice: med.unit_price,
        lineTotal,
      });

      db.prepare('UPDATE medicines SET stock_qty = stock_qty - ? WHERE id = ?').run(qty, med.id);
    }

    const suffix = crypto.randomInt(1000, 9999);
    const orderCode = `PHM-2026-${suffix}`;
    const receiptNumber = `RCPT-2026-${crypto.randomInt(1000, 9999)}`;
    const modePrefix = paymentMode === 'UPI' ? 'UPI' : paymentMode === 'Card' ? 'CRD' : 'NBK';
    const transactionId = `TXN-${modePrefix}-${crypto.randomInt(10000000, 99999999)}`;

    const orderRes = db
      .prepare(
        `INSERT INTO pharmacy_orders
         (order_code, patient_id, consultation_id, status, total_amount, delivery_address)
         VALUES (?, ?, ?, 'Paid', ?, ?)`
      )
      .run(orderCode, patientId, consultationId ? Number(consultationId) : null, totalAmount, resolvedAddress);

    const orderId = Number(orderRes.lastInsertRowid);
    const itemStmt = db.prepare(
      `INSERT INTO pharmacy_order_items
       (order_id, prescription_id, medicine_id, medicine_name, quantity, unit_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const item of preparedItems) {
      itemStmt.run(
        orderId,
        item.prescriptionId,
        item.medicineId,
        item.medicineName,
        item.quantity,
        item.unitPrice,
        item.lineTotal
      );
    }

    db.prepare(
      `INSERT INTO payment_receipts
       (receipt_number, order_id, patient_id, transaction_id, payment_mode, payment_details, amount_paid)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(receiptNumber, orderId, patientId, transactionId, paymentMode, normalizedPaymentDetails, totalAmount);

    db.exec('COMMIT');

    const [createdOrder] = getOrdersWithItemsAndReceipts('WHERE o.id = ?', [orderId]);
    res.status(201).json({
      order: createdOrder,
      message: 'Payment successful! Pharmacy order confirmed and receipt generated.',
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

export default router;
