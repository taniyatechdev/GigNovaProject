import { pool } from './db.js';

function parseJson(value) {
  if (typeof value === 'string') return JSON.parse(value);
  return value;
}

export async function saveOrder(order) {
  await pool.execute(
    `INSERT INTO payment_orders (razorpay_order_id, order_data)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE order_data = VALUES(order_data)`,
    [order.razorpayOrderId, JSON.stringify(order)]
  );
}

export async function getOrder(orderId) {
  const [rows] = await pool.execute(
    'SELECT order_data FROM payment_orders WHERE razorpay_order_id = ? LIMIT 1',
    [orderId]
  );
  return rows.length ? parseJson(rows[0].order_data) : null;
}

export async function savePayment(payment) {
  await pool.execute(
    `INSERT INTO payments
      (razorpay_payment_id, client_key, freelancer_key, payment_data)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       client_key = VALUES(client_key),
       freelancer_key = VALUES(freelancer_key),
       payment_data = VALUES(payment_data)`,
    [
      payment.razorpayPaymentId,
      String(payment.clientKey || '').trim().toLowerCase(),
      String(payment.freelancerKey || '').trim().toLowerCase(),
      JSON.stringify(payment)
    ]
  );
  return payment;
}

export async function getPaymentsForClient(clientKey) {
  const [rows] = await pool.execute(
    'SELECT payment_data FROM payments WHERE client_key = ? ORDER BY created_at DESC',
    [String(clientKey).trim().toLowerCase()]
  );
  return rows.map((row) => parseJson(row.payment_data));
}

export async function getPaymentsForUser(userKey) {
  const key = String(userKey).trim().toLowerCase();
  const [rows] = await pool.execute(
    `SELECT payment_data FROM payments
     WHERE client_key = ? OR freelancer_key = ?
     ORDER BY created_at DESC`,
    [key, key]
  );
  return rows.map((row) => parseJson(row.payment_data));
}
export async function getAllPayments() {
  const [rows] = await pool.execute(
    `SELECT payment_data FROM payments
     ORDER BY created_at DESC`
  );

  return rows.map((row) => parseJson(row.payment_data));
}

export async function saveWebhookEvent(eventId, eventType) {
  const [result] = await pool.execute(
    `INSERT IGNORE INTO webhook_events (event_id, event_type, received_at)
     VALUES (?, ?, ?)`,
    [eventId, eventType, new Date().toISOString()]
  );
  return result.affectedRows === 1;
}