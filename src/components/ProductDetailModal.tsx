import { useEffect, useState } from 'react';
import { Minus, Plus, Snowflake, Sun, Sprout, Star, X } from 'lucide-react';
import { Product, Review } from '../types';
import { ProductArtwork } from './ProductArtwork';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, variantLabel: string, unitPrice: number, quantity: number) => void;
  authToken: string | null;
  defaultAuthorName?: string;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
  authToken,
  defaultAuthorName = '',
}: ProductDetailModalProps) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    if (!product) return;
    setSelectedVariantIdx(0);
    setQuantity(1);
    setAuthorName(defaultAuthorName);
    setReviewError('');
    setLoadingReviews(true);
    fetch(`/api/products/${product.id}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.reviews)) setReviews(data.reviews);
      })
      .catch(() => {})
      .finally(() => setLoadingReviews(false));
  }, [product, defaultAuthorName]);

  if (!product) return null;

  const variants = product.variants.length > 0 ? product.variants : [{ label: product.unit_label, multiplier: 1 }];
  const activeVariant = variants[selectedVariantIdx] || variants[0];
  const unitPrice = Math.round(product.price * activeVariant.multiplier);
  const maxQty = Math.max(0, product.stock);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ authorName, rating, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not post review');
      } else {
        setReviews((prev) => [data.review, ...prev]);
        setComment('');
      }
    } catch {
      setReviewError('Network error submitting review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const renderStorageIcon = () => {
    if (product.seafood_state === 'Wet') return <Snowflake className="w-4 h-4 text-[#0F4C5C] shrink-0" />;
    if (product.seafood_state === 'Dry') return <Sun className="w-4 h-4 text-amber-700 shrink-0" />;
    return <Sprout className="w-4 h-4 text-[#14532D] shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white sm:rounded-xl border border-[#E5E3DD] shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 bg-white/95 backdrop-blur border-b border-[#E5E3DD]">
          <div className="flex items-center gap-2 text-xs text-[#52525B] truncate">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{product.sku}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{product.vendor_name}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 -mr-1 rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F2F0EC] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 sm:p-7">
          {/* Sticky Left Media */}
          <div className="space-y-4">
            <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F2F0EC] border border-[#E5E3DD]">
              <ProductArtwork
                imageUrl={product.image_url}
                artworkKey={product.artwork_key}
                category={product.category}
                alt={product.name}
              />
            </div>

            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E3DD] space-y-2 text-sm">
              <div className="flex items-center gap-2 font-medium text-[#18181B]">
                {renderStorageIcon()}
                <span>{product.storage_type}</span>
                {product.seafood_state !== 'N/A' && (
                  <>
                    <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                    <span className="text-xs font-medium text-[#52525B]">{product.seafood_state} Seafood</span>
                  </>
                )}
              </div>
              <p className="text-xs text-[#52525B] leading-relaxed">{product.harvest_note}</p>
            </div>
          </div>

          {/* Contiguous Purchase Module */}
          <div className="flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#52525B]">
                  {product.origin} · Sold by {product.vendor_name}
                </p>
                <h2 id="pdp-title" className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B]">
                  {product.name}
                </h2>
              </div>

              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181B]">
                  ₱{unitPrice.toLocaleString()}
                </span>
                {product.compare_at_price && selectedVariantIdx === 0 && (
                  <span className="text-sm font-mono tabular-nums text-[#71717A] line-through">
                    ₱{product.compare_at_price.toLocaleString()}
                  </span>
                )}
                <span className="text-xs text-[#52525B]">
                  {product.stock > 0 ? `${product.stock} units available` : 'Out of stock'}
                </span>
              </div>

              <p className="text-sm text-[#3F3F46] leading-relaxed">{product.description}</p>

              {/* Pack Variant Selector */}
              <div className="space-y-2 pt-1">
                <span className="block text-xs font-medium text-[#52525B]">Select Weight / Pack</span>
                <div className="flex flex-wrap gap-2">
                  {variants.map((v, idx) => {
                    const active = idx === selectedVariantIdx;
                    return (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                          active
                            ? 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-white text-[#18181B] border-[#E5E3DD] hover:border-[#14532D]/50'
                        }`}
                      >
                        {v.label} · ₱{Math.round(product.price * v.multiplier).toLocaleString()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity & Buy */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="inline-flex items-center justify-between border border-[#E5E3DD] rounded-lg bg-[#FAF9F6] px-1 h-11">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-9 flex items-center justify-center text-[#18181B] hover:bg-white rounded-md transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-medium tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(maxQty || 1, q + 1))}
                    className="w-10 h-9 flex items-center justify-center text-[#18181B] hover:bg-white rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => {
                    onAddToCart(product, activeVariant.label, unitPrice, quantity);
                    onClose();
                  }}
                  className="flex-1 h-11 px-5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:bg-[#D4D4D8] disabled:text-[#71717A] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {product.stock > 0
                    ? `Add to Bag · ₱${(unitPrice * quantity).toLocaleString()}`
                    : 'Currently Sold Out'}
                </button>
              </div>
            </div>

            {/* Customer Reviews */}
            <div className="pt-5 border-t border-[#E5E3DD] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#18181B]">
                  Customer Reviews ({reviews.length})
                </h3>
                <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-[#18181B]">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>{product.avg_rating?.toFixed(1) || '5.0'}</span>
                </div>
              </div>

              <div className="space-y-3 max-h-44 overflow-y-auto pr-1">
                {loadingReviews ? (
                  <p className="text-xs text-[#71717A]">Loading verified reviews…</p>
                ) : reviews.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No reviews yet. Be the first to review this harvest.</p>
                ) : (
                  reviews.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E5E3DD] space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#18181B]">{r.author_name}</span>
                        <span className="font-mono text-amber-600">{'★'.repeat(r.rating)}</span>
                      </div>
                      <p className="text-xs text-[#3F3F46] leading-relaxed">{r.comment}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleReviewSubmit} className="space-y-2 pt-2 border-t border-[#E5E3DD]">
                <p className="text-xs font-medium text-[#52525B]">Leave a Review</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Your name"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                  />
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    aria-label="Rating"
                    className="px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={3}>3 Stars</option>
                    <option value={2}>2 Stars</option>
                    <option value={1}>1 Star</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Share freshness, taste, or delivery notes…"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#18181B] text-white hover:bg-[#27272A] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {submittingReview ? 'Posting…' : 'Post'}
                  </button>
                </div>
                {reviewError && <p className="text-xs text-red-600">{reviewError}</p>}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
