'use client';
import { useEffect, useState } from 'react';

/** After PayPal approval: asks our server to capture. "Paid" is decided by the server's verified capture only. */
export function CaptureStatus({ orderId }: { orderId: string }) {
  const [status, setStatus] = useState<string>('capturing');
  useEffect(() => {
    fetch(`/api/checkout/orders/${orderId}/capture`, { method: 'POST' })
      .then((r) => r.json()).then((j) => setStatus(j.status ?? 'error')).catch(() => setStatus('error'));
  }, [orderId]);
  if (status === 'capturing') return <p>Confirming your payment with PayPal…</p>;
  if (status === 'paid' || status === 'fulfilment_pending') return <p className="text-success">Payment confirmed. Order reference <strong>{orderId.slice(0, 8)}</strong>. We’ll email you when it ships.</p>;
  if (status === 'payment_pending') return <p>Your payment is still processing. We’ll email you once PayPal confirms it.</p>;
  return <p className="text-danger">We couldn’t confirm the payment. You have not been charged twice; please contact support with reference {orderId.slice(0, 8)}.</p>;
}
