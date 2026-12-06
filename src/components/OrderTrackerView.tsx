import { useEffect, useState } from 'react';
import { Check, Package, Search, Truck } from 'lucide-react';
import { Order, OrderStatus } from '../types';

interface OrderTrackerViewProps {
  initialOrderNumber?: string;
  initialEmail?: string;
  authToken: string | null;
}

const STEPS: OrderStatus[] = ['Confirmed', 'Packing', 'Dispatched', 'Delivered'];

export function OrderTrackerView({ initialOrderNumber = '', initialEmail = '', authToken }: OrderTrackerViewProps) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState(initialEmail);
  const [order, setOrder] = useState<Order | null>(null);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookupOrder = async (num: string, em: string) => {
    const cleanNum = num.trim().toUpperCase();
    if (!cleanNum) return;
    setLoading(true);
    setError('');
    try {
      const qs = em.trim() ? `?email=${encodeURIComponent(em.trim())}` : '';
      const res = await fetch(`/api/orders/track/${encodeURIComponent(cleanNum)}${qs}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || 'Could not locate order');
      } else {
        setOrder({ ...data.order, items: data.items });
      }
    } catch {
      setError('Network error looking up order');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderNumber) {
      setOrderNumber(initialOrderNumber);
      setEmail(initialEmail);
      lookupOrder(initialOrderNumber, initialEmail);
    }
  }, [initialOrderNumber, initialEmail]);

  useEffect(() => {
    if (!authToken) {
      setMyOrders([]);
      return;
    }
    fetch('/api/orders/mine', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((data) => {
        if (Array.isArray(data.orders)) setMyOrders(data.orders);
      })
      .catch(() => {});
  }, [authToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupOrder(orderNumber, email);
  };

  const currentRank = order ? STEPS.indexOf(order.status) : -1;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-medium text-[#52525B]">Real-Time Fulfillment &amp; Cold-Chain Verification</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#18181B]">Track Your Harvest Order</h1>
        <p className="text-sm text-[#52525B]">
          Enter your order reference and recipient email to verify packing, dispatch, and delivery status across all vendors.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-5 rounded-xl bg-white border border-[#E5E3DD] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <label className="sm:col-span-4 block space-y-1">
          <span className="text-xs font-medium text-[#52525B]">Order Code</span>
          <input
            type="text"
            required
            placeholder="e.g. TH-1001"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
          />
        </label>
        <label className="sm:col-span-5 block space-y-1">
          <span className="text-xs font-medium text-[#52525B]">Recipient Email</span>
          <input
            type="email"
            placeholder="sofia.alcaraz@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
          />
        </label>
        <div className="sm:col-span-3 flex gap-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full h-[42px] px-4 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Searching…' : 'Track Order'}</span>
          </button>
        </div>
        <div className="sm:col-span-12 flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
          <span>Sample order lookup:</span>
          <button
            type="button"
            onClick={() => {
              setOrderNumber('TH-1006');
              setEmail('diego.n@example.com');
              lookupOrder('TH-1006', 'diego.n@example.com');
            }}
            className="font-mono text-[#14532D] underline hover:no-underline"
          >
            TH-1006 (diego.n@example.com)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              setOrderNumber('TH-1001');
              setEmail('sofia.alcaraz@example.com');
              lookupOrder('TH-1001', 'sofia.alcaraz@example.com');
            }}
            className="font-mono text-[#14532D] underline hover:no-underline"
          >
            TH-1001 (sofia.alcaraz@example.com)
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {order && (
        <div className="p-6 rounded-xl bg-white border border-[#E5E3DD] space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E3DD]">
            <div>
              <p className="text-xs font-mono text-[#52525B]">
                {order.order_number} · Ref {order.payment_reference}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[#18181B]">
                {order.customer_name} — {order.city}
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                {order.delivery_address}, {order.city} {order.postal_code} · Window: {order.delivery_window}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#52525B]">
                {order.payment_method.toUpperCase()} · {order.payment_status === 'paid' ? 'Paid' : 'Pending COD'}
              </p>
              <p className="text-xl font-mono font-semibold tabular-nums text-[#18181B]">
                ₱{order.total_amount.toLocaleString()}
              </p>
            </div>
          </div>

          {/* 4-Stage Stepper */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STEPS.map((step, idx) => {
              const completed = idx <= currentRank;
              return (
                <div
                  key={step}
                  className={`p-3.5 rounded-lg border ${
                    completed ? 'bg-[#F0F7F2] border-[#14532D]/30' : 'bg-[#FAF9F6] border-[#E5E3DD]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-mono ${completed ? 'text-[#14532D] font-semibold' : 'text-[#71717A]'}`}>
                      0{idx + 1}
                    </span>
                    {completed ? (
                      <Check className="w-4 h-4 text-[#14532D]" />
                    ) : idx === 2 ? (
                      <Truck className="w-4 h-4 text-[#A1A1AA]" />
                    ) : (
                      <Package className="w-4 h-4 text-[#A1A1AA]" />
                    )}
                  </div>
                  <p className={`mt-2 text-sm font-semibold ${completed ? 'text-[#18181B]' : 'text-[#71717A]'}`}>
                    {step}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Vendor-split line items */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E3DD] text-xs text-[#52525B]">
                  <th className="py-2.5 pr-4 font-medium">Item</th>
                  <th className="py-2.5 pr-4 font-medium">Vendor</th>
                  <th className="py-2.5 pr-4 font-medium">Pack / Qty</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3DD]">
                {(order.items || []).map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#18181B]">{item.product_name}</p>
                      <p className="text-xs text-[#52525B] font-mono">{item.sku}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#52525B]">{item.vendor_name || 'Partner Vendor'}</td>
                    <td className="py-3 pr-4 text-xs text-[#18181B]">
                      {item.variant_label} × <span className="font-mono tabular-nums">{item.quantity}</span>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-[#14532D]">{item.fulfillment_status}</td>
                    <td className="py-3 text-right font-mono tabular-nums font-medium text-[#18181B]">
                      ₱{item.line_total.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {myOrders.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-[#18181B]">Your Recent Orders</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {myOrders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setOrderNumber(o.order_number);
                  setEmail(o.customer_email);
                  setOrder(o);
                }}
                className="text-left p-4 rounded-xl bg-white border border-[#E5E3DD] hover:border-[#14532D] transition-colors space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#14532D]">{o.order_number}</span>
                  <span className="text-[#52525B]">{o.status}</span>
                </div>
                <p className="text-sm font-medium text-[#18181B]">{o.delivery_window}</p>
                <p className="text-xs font-mono tabular-nums text-[#52525B]">₱{o.total_amount.toLocaleString()}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
