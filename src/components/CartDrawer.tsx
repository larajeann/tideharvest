import { useState, type FormEvent } from 'react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { CartItem } from '../types';
import { ProductArtwork } from './ProductArtwork';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  promoCode: string | null;
  promoDiscount: number;
  freeShipByPromo: boolean;
  onClose: () => void;
  onUpdateQty: (productId: number, variantLabel: string, nextQty: number) => void;
  onRemoveItem: (productId: number, variantLabel: string) => void;
  onApplyPromo: (code: string | null, discountAmount: number, freeShip: boolean) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  promoCode,
  promoDiscount,
  freeShipByPromo,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onApplyPromo,
  onProceedToCheckout,
}: CartDrawerProps) {
  const [promoInput, setPromoInput] = useState('');
  const [promoMessage, setPromoMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const freeThreshold = 1500;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);
  const shippingFee = items.length === 0 ? 0 : freeShipByPromo || subtotal >= freeThreshold ? 0 : 120;
  const grandTotal = Math.max(0, subtotal - promoDiscount + shippingFee);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = promoInput.trim().toUpperCase();
    if (!clean) return;
    setCheckingPromo(true);
    setPromoMessage(null);
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoMessage({ type: 'err', text: data.error || 'Invalid promo code' });
      } else {
        const discount = data.type === 'percent' ? Math.round((subtotal * data.value) / 100) : 0;
        const freeShip = data.type === 'freeship';
        onApplyPromo(data.code, discount, freeShip);
        setPromoMessage({ type: 'ok', text: `${data.code} applied · ${data.label}` });
      }
    } catch {
      setPromoMessage({ type: 'err', text: 'Could not validate promo code' });
    } finally {
      setCheckingPromo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Shopping Bag" onClick={onClose}>
      <aside
        className="w-full sm:max-w-md h-full bg-white border-l border-[#E5E3DD] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E3DD]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#14532D]" />
            <h2 className="text-lg font-semibold text-[#18181B]">
              Your Market Bag ({items.reduce((acc, i) => acc + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 -mr-1 rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F2F0EC] min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Cold-Chain Shipping Progress */}
        {items.length > 0 && (
          <div className="px-5 py-3 bg-[#FAF9F6] border-b border-[#E5E3DD]">
            <p className="text-xs text-[#3F3F46]">
              {remainingForFree === 0 || freeShipByPromo
                ? 'Complimentary insulated cold-chain delivery unlocked.'
                : `Add ₱${remainingForFree.toLocaleString()} more for free cold-chain delivery (₱1,500+).`}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#E5E3DD] overflow-hidden">
              <div
                className="h-full bg-[#14532D] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.round((subtotal / freeThreshold) * 100))}%` }}
              />
            </div>
          </div>
        )}

        {/* Line Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm font-medium text-[#18181B]">Your market bag is empty</p>
              <p className="text-xs text-[#52525B] max-w-xs mx-auto">
                Add orchard fruits, hydroponic greens, or chilled wet &amp; sun-dried seafood to begin checkout.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const key = `${item.product.id}-${item.variantLabel}`;
              return (
                <div key={key} className="flex gap-3.5 pb-4 border-b border-[#E5E3DD] last:border-b-0">
                  <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#F2F0EC] border border-[#E5E3DD] shrink-0">
                    <ProductArtwork
                      imageUrl={item.product.image_url}
                      artworkKey={item.product.artwork_key}
                      category={item.product.category}
                      alt={item.product.name}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#18181B] truncate">{item.product.name}</p>
                        <p className="text-xs text-[#52525B] truncate">
                          {item.variantLabel} · {item.product.storage_type}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.product.name}`}
                        onClick={() => onRemoveItem(item.product.id, item.variantLabel)}
                        className="p-1.5 text-[#71717A] hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E5E3DD] rounded-md bg-[#FAF9F6]">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => onUpdateQty(item.product.id, item.variantLabel, item.quantity - 1)}
                          className="w-8 h-8 flex items-center justify-center text-[#18181B] hover:bg-white rounded-l-md"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= item.product.stock}
                          onClick={() => onUpdateQty(item.product.id, item.variantLabel, item.quantity + 1)}
                          className="w-8 h-8 flex items-center justify-center text-[#18181B] hover:bg-white disabled:opacity-40 rounded-r-md"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="font-mono text-sm font-semibold tabular-nums text-[#18181B]">
                        ₱{(item.unitPrice * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Promo & Summary */}
        {items.length > 0 && (
          <div className="p-5 bg-[#FAF9F6] border-t border-[#E5E3DD] space-y-4">
            <form onSubmit={handleApplyPromo} className="space-y-1.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Promo code (e.g. HARVEST10)"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-[#E5E3DD] bg-white uppercase focus:outline-none focus:border-[#14532D]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={checkingPromo}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-[#18181B] whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </div>
              {promoMessage && (
                <p className={`text-xs ${promoMessage.type === 'ok' ? 'text-[#14532D]' : 'text-red-600'}`}>
                  {promoMessage.text}
                </p>
              )}
              {promoCode && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyPromo(null, 0, false);
                    setPromoInput('');
                    setPromoMessage(null);
                  }}
                  className="text-xs text-[#52525B] underline hover:text-[#18181B]"
                >
                  Remove {promoCode}
                </button>
              )}
            </form>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₱{subtotal.toLocaleString()}</span>
              </div>
              {promoDiscount > 0 && (
                <div className="flex justify-between text-[#14532D]">
                  <span>Discount ({promoCode})</span>
                  <span className="font-mono tabular-nums">-₱{promoDiscount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52525B]">
                <span>Cold-Chain Delivery</span>
                <span className="font-mono tabular-nums">
                  {shippingFee === 0 ? 'Free' : `₱${shippingFee.toLocaleString()}`}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E5E3DD] flex justify-between font-semibold text-[#18181B]">
                <span>Estimated Total</span>
                <span className="font-mono text-base tabular-nums">₱{grandTotal.toLocaleString()}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full h-11 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
