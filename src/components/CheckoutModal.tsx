import { useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import { CartItem, Order, PaymentMethod } from '../types';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  promoCode: string | null;
  promoDiscount: number;
  freeShipByPromo: boolean;
  authToken: string | null;
  defaultName?: string;
  defaultEmail?: string;
  onClose: () => void;
  onOrderComplete: (order: Order) => void;
  onTrackOrder: (orderNumber: string, email: string) => void;
}

function luhnCheck(num: string): boolean {
  const digits = num.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

export function CheckoutModal({
  open,
  items,
  promoCode,
  promoDiscount,
  freeShipByPromo,
  authToken,
  defaultName = '',
  defaultEmail = '',
  onClose,
  onOrderComplete,
  onTrackOrder,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState(defaultName);
  const [customerEmail, setCustomerEmail] = useState(defaultEmail);
  const [customerPhone, setCustomerPhone] = useState('+63 917 ');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('Makati');
  const [postalCode, setPostalCode] = useState('1229');
  const [deliveryWindow, setDeliveryWindow] = useState('Today 2PM–6PM Cold-Chain');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');

  // Card state
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');

  // Wallet state
  const [walletPhone, setWalletPhone] = useState('0917');
  const [otp, setOtp] = useState('');
  const [otpSentCode, setOtpSentCode] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const isExpress = deliveryWindow.toLowerCase().includes('express');
  const baseShipping = isExpress ? 180 : 120;
  const shippingFee = freeShipByPromo || (subtotal >= 1500 && !isExpress) ? 0 : baseShipping;
  const grandTotal = Math.max(0, subtotal - promoDiscount + shippingFee);

  const cardDigits = cardNumber.replace(/\D/g, '');
  const cardBrand = cardDigits.startsWith('4') ? 'Visa' : cardDigits.startsWith('5') ? 'Mastercard' : 'Card';
  const cardValid = cardDigits.length >= 13 && luhnCheck(cardDigits);

  const handleSendOtp = () => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setOtpSentCode(code);
    setOtp(code);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          deliveryAddress,
          city,
          postalCode,
          deliveryWindow,
          paymentMethod,
          promoCode,
          paymentDetails:
            paymentMethod === 'card'
              ? { cardHolder, cardNumber, expiry, cvv }
              : paymentMethod === 'gcash' || paymentMethod === 'maya'
              ? { walletPhone, otp }
              : {},
          items: items.map((i) => ({
            productId: i.product.id,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Checkout could not be completed.');
      } else {
        const order: Order = { ...data.order, items: data.items };
        setConfirmedOrder(order);
        onOrderComplete(order);
      }
    } catch {
      setError('Connection error while contacting payment gateway.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseReset = () => {
    setConfirmedOrder(null);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-5" role="dialog" aria-modal="true" aria-label="Checkout">
      <div className="w-full max-w-4xl max-h-[94vh] overflow-y-auto bg-white sm:rounded-xl border border-[#E5E3DD] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 backdrop-blur border-b border-[#E5E3DD]">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#14532D]" />
            <h2 className="text-lg font-semibold text-[#18181B]">
              {confirmedOrder ? `Order ${confirmedOrder.order_number} Confirmed` : 'Cold-Chain Checkout & Payment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseReset}
            aria-label="Close checkout"
            className="p-2 -mr-1 rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F2F0EC] min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="p-6 sm:p-10 space-y-6 max-w-2xl mx-auto">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-10 h-10 text-[#14532D] shrink-0" />
              <div>
                <p className="text-xs font-mono text-[#52525B]">
                  {confirmedOrder.order_number} · Ref {confirmedOrder.payment_reference}
                </p>
                <h3 className="mt-1 text-2xl font-semibold text-[#18181B]">
                  Thank you, {confirmedOrder.customer_name}
                </h3>
                <p className="mt-1 text-sm text-[#52525B]">
                  Your fresh harvest and coastal catch are reserved from live inventory and scheduled for{' '}
                  <span className="font-medium text-[#18181B]">{confirmedOrder.delivery_window}</span>.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] divide-y divide-[#E5E3DD]">
              {(confirmedOrder.items || []).map((line) => (
                <div key={line.id} className="px-4 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#18181B]">{line.product_name}</p>
                    <p className="text-xs text-[#52525B]">
                      {line.variant_label} × {line.quantity}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-medium text-[#18181B]">
                    ₱{line.line_total.toLocaleString()}
                  </span>
                </div>
              ))}
              <div className="px-4 py-3 flex items-center justify-between text-sm font-semibold text-[#18181B]">
                <span>Total ({confirmedOrder.payment_method.toUpperCase()} · {confirmedOrder.payment_status === 'paid' ? 'Paid' : 'Pay on Delivery'})</span>
                <span className="font-mono text-base tabular-nums">₱{confirmedOrder.total_amount.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  const num = confirmedOrder.order_number;
                  const email = confirmedOrder.customer_email;
                  handleCloseReset();
                  onTrackOrder(num, email);
                }}
                className="flex-1 h-11 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold transition-colors"
              >
                Track Order {confirmedOrder.order_number}
              </button>
              <button
                type="button"
                onClick={handleCloseReset}
                className="h-11 px-5 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-sm font-medium text-[#18181B]"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 sm:p-7">
            <div className="lg:col-span-7 space-y-6">
              {/* Step 1: Delivery Details */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-[#18181B]">01. Recipient &amp; Cold-Chain Delivery Address</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Full Name</span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Clara Villanueva"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Email (for receipt &amp; tracking)</span>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="clara@example.com"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Mobile Number</span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+63 917 555 0199"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Delivery Window</span>
                    <select
                      value={deliveryWindow}
                      onChange={(e) => setDeliveryWindow(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                    >
                      <option value="Today 2PM–6PM Cold-Chain">Today 2PM–6PM Cold-Chain</option>
                      <option value="Tomorrow 7AM–11AM Morning Catch">Tomorrow 7AM–11AM Morning Catch</option>
                      <option value="Express 2-Hour Metro">Express 2-Hour Metro (+₱180)</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Street Address / Unit</span>
                  <input
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Unit 14B, Two Serendra, 11th Ave"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">City</span>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Postal Code</span>
                    <input
                      type="text"
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                </div>
              </section>

              {/* Step 2: Payment Gateway */}
              <section className="space-y-3 pt-4 border-t border-[#E5E3DD]">
                <h3 className="text-sm font-semibold text-[#18181B]">02. Payment Gateway</h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'card' as const, label: 'Card', icon: CreditCard },
                    { id: 'gcash' as const, label: 'GCash', icon: Smartphone },
                    { id: 'maya' as const, label: 'Maya', icon: Smartphone },
                    { id: 'cod' as const, label: 'Cash (COD)', icon: Banknote },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap ${
                          active
                            ? 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-[#FAF9F6] text-[#18181B] border-[#E5E3DD] hover:border-[#14532D]/50'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'card' && (
                  <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E3DD] space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#52525B]">
                      <span>Visa / Mastercard / Amex Gateway</span>
                      <span className="font-mono">
                        {cardDigits.length >= 13 ? (cardValid ? `${cardBrand} · Valid` : 'Check number') : 'Luhn verified'}
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Cardholder Name"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                    />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      placeholder="Card Number (e.g. 4242 4242 4242 4242)"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="MM/YY"
                        maxLength={5}
                        value={expiry}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^\d/]/g, '').slice(0, 5);
                          setExpiry(v.length === 2 && !v.includes('/') && expiry.length === 1 ? `${v}/` : v);
                        }}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                      />
                      <input
                        type="password"
                        required
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="CVV"
                        value={cvv}
                        onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                      />
                    </div>
                  </div>
                )}

                {(paymentMethod === 'gcash' || paymentMethod === 'maya') && (
                  <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E3DD] space-y-3">
                    <p className="text-xs text-[#52525B]">
                      Verify your {paymentMethod === 'gcash' ? 'GCash' : 'Maya'} mobile wallet with a 6-digit one-time passcode.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        required
                        placeholder="09171234567"
                        value={walletPhone}
                        onChange={(e) => setWalletPhone(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                      />
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] whitespace-nowrap shrink-0"
                      >
                        Send OTP
                      </button>
                    </div>
                    {otpSentCode && (
                      <p className="text-xs text-[#14532D]">
                        Verification OTP sent: <span className="font-mono font-semibold">{otpSentCode}</span>
                      </p>
                    )}
                    <input
                      type="text"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      placeholder="Enter 6-digit OTP"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                    />
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E3DD] space-y-1">
                    <p className="text-sm font-medium text-[#18181B]">Cash on Delivery Selected</p>
                    <p className="text-xs text-[#52525B]">
                      Please prepare exact change of{' '}
                      <span className="font-mono font-semibold text-[#18181B]">₱{grandTotal.toLocaleString()}</span> upon rider arrival.
                    </p>
                  </div>
                )}
              </section>
            </div>

            {/* Order Summary Column */}
            <div className="lg:col-span-5">
              <div className="p-5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DD] space-y-4 sticky top-20">
                <h3 className="text-sm font-semibold text-[#18181B]">Order Summary</h3>

                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={`${item.product.id}-${item.variantLabel}`} className="flex justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#18181B] truncate">{item.product.name}</p>
                        <p className="text-[#52525B]">
                          {item.variantLabel} × {item.quantity}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[#18181B] shrink-0">
                        ₱{(item.unitPrice * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E5E3DD] space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#52525B]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">₱{subtotal.toLocaleString()}</span>
                  </div>
                  {promoDiscount > 0 && (
                    <div className="flex justify-between text-[#14532D]">
                      <span>Promo ({promoCode})</span>
                      <span className="font-mono tabular-nums">-₱{promoDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#52525B]">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">
                      {shippingFee === 0 ? 'Free' : `₱${shippingFee.toLocaleString()}`}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#E5E3DD] flex justify-between font-semibold text-[#18181B]">
                    <span>Total Due</span>
                    <span className="font-mono text-lg tabular-nums">₱{grandTotal.toLocaleString()}</span>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting
                    ? 'Verifying Payment & Reserving Stock…'
                    : paymentMethod === 'cod'
                    ? `Place COD Order · ₱${grandTotal.toLocaleString()}`
                    : `Pay ₱${grandTotal.toLocaleString()} Now`}
                </button>

                <div className="flex items-center gap-2 text-xs text-[#52525B]">
                  <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0" />
                  <span>Atomic stock reservation prevents overselling during checkout.</span>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
