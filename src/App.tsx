import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Menu,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  Sprout,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { AuthUser, CartItem, Order, Product } from './types';
import { ProductArtwork } from './components/ProductArtwork';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { OrderTrackerView } from './components/OrderTrackerView';
import { VendorPortal } from './components/VendorPortal';

type AppView = 'market' | 'orders' | 'vendor';
type CategoryFilter = 'All' | 'Fruits' | 'Vegetables' | 'Wet Seafood' | 'Dry Seafood';

export default function App() {
  const [view, setView] = useState<AppView>('market');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Catalog state
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  // Card-level variant selections
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<number, number>>({});

  // PDP / Cart / Checkout state
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [freeShipByPromo, setFreeShipByPromo] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  // Order tracker deep link
  const [trackTarget, setTrackTarget] = useState<{ orderNumber: string; email: string }>({
    orderNumber: '',
    email: '',
  });

  // Auth held strictly in React memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    setCatalogError('');
    try {
      const res = await fetch('/api/products');
      if (!res.ok) throw new Error('Failed to load catalog');
      const data = await res.json();
      setProducts(Array.isArray(data.products) ? data.products : []);
    } catch {
      setCatalogError('Unable to load fresh market catalog right now.');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (q) {
        const hay = `${p.name} ${p.origin} ${p.category} ${p.seafood_state} ${p.vendor_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'name_asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [products, categoryFilter, searchQuery, sortBy, inStockOnly]);

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleAddToCart = (product: Product, variantLabel: string, unitPrice: number, qtyToAdd: number) => {
    if (product.stock <= 0) return;

    setCart((prev) => {
      const existingTotalForProduct = prev
        .filter((i) => i.product.id === product.id)
        .reduce((sum, i) => sum + i.quantity, 0);
      const allowedAdd = Math.min(qtyToAdd, Math.max(0, product.stock - existingTotalForProduct));
      if (allowedAdd <= 0) return prev;

      const idx = prev.findIndex((i) => i.product.id === product.id && i.variantLabel === variantLabel);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + allowedAdd, product } : item
        );
      }
      return [...prev, { product, variantLabel, unitPrice, quantity: allowedAdd }];
    });

    setAddedFeedback(`${product.name} (${variantLabel}) added to bag`);
    window.setTimeout(() => {
      setAddedFeedback((curr) => (curr?.includes(product.name) ? null : curr));
    }, 2400);
  };

  const handleUpdateQty = (productId: number, variantLabel: string, nextQty: number) => {
    if (nextQty <= 0) {
      handleRemoveItem(productId, variantLabel);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id === productId && item.variantLabel === variantLabel) {
          const capped = Math.min(nextQty, item.product.stock);
          return { ...item, quantity: capped };
        }
        return item;
      })
    );
  };

  const handleRemoveItem = (productId: number, variantLabel: string) => {
    setCart((prev) => prev.filter((item) => !(item.product.id === productId && item.variantLabel === variantLabel)));
  };

  const handleOrderComplete = (_order: Order) => {
    setCart([]);
    setPromoCode(null);
    setPromoDiscount(0);
    setFreeShipByPromo(false);
    fetchProducts();
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setAuthUser(null);
  };

  const navigateToCategory = (cat: CategoryFilter) => {
    setView('market');
    setCategoryFilter(cat);
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#18181B]">
      {/* Top Bar Contract: 1 row, 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur border-b border-[#E5E3DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 -ml-2 rounded-lg text-[#18181B] hover:bg-[#F2F0EC] min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setView('market');
                setCategoryFilter('All');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-display text-xl font-bold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
            >
              Tide &amp; Harvest
            </a>
          </div>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]" aria-label="Primary">
            <button
              type="button"
              onClick={() => navigateToCategory('All')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] hover:underline underline-offset-4 ${
                view === 'market' && categoryFilter === 'All' ? 'text-[#18181B] underline' : ''
              }`}
            >
              Market
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Fruits')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] hover:underline underline-offset-4 ${
                view === 'market' && (categoryFilter === 'Fruits' || categoryFilter === 'Vegetables')
                  ? 'text-[#18181B] underline'
                  : ''
              }`}
            >
              Produce
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Wet Seafood')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] hover:underline underline-offset-4 ${
                view === 'market' && (categoryFilter === 'Wet Seafood' || categoryFilter === 'Dry Seafood')
                  ? 'text-[#18181B] underline'
                  : ''
              }`}
            >
              Seafood
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] hover:underline underline-offset-4 ${
                view === 'orders' ? 'text-[#18181B] underline' : ''
              }`}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => setView('vendor')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] hover:underline underline-offset-4 ${
                view === 'vendor' ? 'text-[#18181B] underline' : ''
              }`}
            >
              Vendor Hub
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="font-mono tabular-nums">Bag ({totalBagCount})</span>
            </button>
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5E3DD] bg-white px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => navigateToCategory('All')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              All Fresh Market
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Fruits')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              Orchard Fruits
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Vegetables')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              Hydroponic Vegetables
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Wet Seafood')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              Wet Seafood (Chilled)
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Dry Seafood')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              Dry Seafood (Sun-Cured)
            </button>
            <button
              type="button"
              onClick={() => {
                setView('orders');
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-[#FAF9F6]"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => {
                setView('vendor');
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#14532D] hover:bg-[#FAF9F6]"
            >
              Vendor Hub
            </button>
          </div>
        )}
      </header>

      {/* Subtle Added-to-Bag Toast */}
      {addedFeedback && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-3 rounded-lg bg-[#18181B] text-white text-xs font-medium shadow-lg flex items-center gap-2.5">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{addedFeedback}</span>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="underline text-emerald-300 hover:text-white ml-1 whitespace-nowrap"
          >
            View Bag
          </button>
        </div>
      )}

      <main className="flex-1">
        {view === 'orders' && (
          <OrderTrackerView
            initialOrderNumber={trackTarget.orderNumber}
            initialEmail={trackTarget.email}
            authToken={authToken}
          />
        )}

        {view === 'vendor' && (
          <VendorPortal
            authToken={authToken}
            authUser={authUser}
            onAuthSuccess={(token, user) => {
              setAuthToken(token);
              setAuthUser(user);
            }}
            onLogout={handleLogout}
            onCatalogMutated={fetchProducts}
          />
        )}

        {view === 'market' && (
          <>
            {/* Section 1: Storefront Hero */}
            <section id="top" className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-6">
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-[#14532D]">
                      Hydroponic Farms · Island Orchards · Coastal Day-Boats
                    </p>
                    <h1
                      className="font-display font-semibold tracking-tight text-[#18181B] text-balance"
                      style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.06 }}
                    >
                      Fresh harvest and coastal catch, delivered chilled.
                    </h1>
                    <p className="text-[15px] sm:text-base text-[#52525B] leading-relaxed max-w-prose">
                      Shop tree-ripened fruits, living-root hydroponic vegetables, ice-packed wet seafood, and artisanal sun-dried pantry staples directly from verified regional producers.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href="#catalog"
                      className="px-6 py-3 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <span>Shop Fresh Market</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setView('vendor')}
                      className="px-5 py-3 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-sm font-medium text-[#18181B] transition-colors whitespace-nowrap"
                    >
                      Vendor Sales Hub
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="aspect-[16/9] lg:aspect-auto lg:h-full min-h-[260px] rounded-xl overflow-hidden border border-[#E5E3DD] bg-[#F2F0EC]">
                    <img
                      src="/src/assets/images/hero_fresh_market_1796048620236.jpg"
                      alt="Fresh hydroponic lettuce, heirloom tomatoes, ripe golden mangoes, tiger prawns on crushed ice, and sun-dried fish"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Full-Width 4-Column Guarantee Strip below Hero Split */}
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-[#E5E3DD]">
                <div className="flex items-start gap-3">
                  <Snowflake className="w-4 h-4 text-[#0F4C5C] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#18181B]">Wet &amp; Dry Separation</p>
                    <p className="text-xs text-[#52525B]">0–4°C gel-ice liners for wet catch; odor-locked dry packs.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Sprout className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#18181B]">Hydroponic Living Roots</p>
                    <p className="text-xs text-[#52525B]">Pesticide-free greens harvested the morning of dispatch.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <PackageCheck className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#18181B]">Atomic Live Inventory</p>
                    <p className="text-xs text-[#52525B]">Stock locks at checkout so every crate is genuinely reserved.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#18181B]">Card, GCash, Maya &amp; COD</p>
                    <p className="text-xs text-[#52525B]">Free standard cold-chain shipping on orders ₱1,500+.</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Featured Marketplace Catalog */}
            <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#52525B]">Daily Harvest &amp; Coastal Marketplace</p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] mt-1">
                    Browse by Category &amp; Storage
                  </h2>
                </div>

                {/* Search & Sort Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      placeholder="Search mangoes, prawns, danggit…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D] min-h-[40px]"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort products"
                    className="px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D] min-h-[40px]"
                  >
                    <option value="featured">Featured</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="name_asc">Name: A to Z</option>
                  </select>
                </div>
              </div>

              {/* Interactive Category Segmented Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F2F0EC] rounded-lg overflow-x-auto max-w-full">
                  {(['All', 'Fruits', 'Vegetables', 'Wet Seafood', 'Dry Seafood'] as CategoryFilter[]).map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                          active ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#52525B] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded border-[#D4D4D8] text-[#14532D] focus:ring-[#14532D]"
                  />
                  <span>In Stock Only ({products.filter((p) => p.stock > 0).length})</span>
                </label>
              </div>

              {catalogError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {catalogError}
                </div>
              )}

              {loadingProducts ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-96 rounded-xl bg-white border border-[#E5E3DD] animate-pulse" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="p-12 rounded-xl bg-white border border-[#E5E3DD] text-center space-y-3">
                  <p className="text-base font-semibold text-[#18181B]">No matching produce or seafood found</p>
                  <p className="text-sm text-[#52525B]">Try clearing your search query or switching categories.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('All');
                      setSearchQuery('');
                      setInStockOnly(false);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-semibold"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
                  {filteredProducts.map((product) => {
                    const variants =
                      product.variants.length > 0
                        ? product.variants
                        : [{ label: product.unit_label, multiplier: 1 }];
                    const vIdx = selectedVariantByProduct[product.id] ?? 0;
                    const activeVariant = variants[vIdx] || variants[0];
                    const unitPrice = Math.round(product.price * activeVariant.multiplier);

                    return (
                      <article
                        key={product.id}
                        className="group bg-white rounded-xl border border-[#E5E3DD] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveProduct(product)}
                          className="aspect-[4/3] w-full bg-[#F2F0EC] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D]"
                        >
                          <ProductArtwork
                            imageUrl={product.image_url}
                            artworkKey={product.artwork_key}
                            category={product.category}
                            alt={product.name}
                            className="transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            {/* Clean Unboxed Metadata */}
                            <div className="flex items-center gap-1.5 text-xs text-[#52525B] truncate">
                              <span className="font-medium text-[#14532D]">{product.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{product.origin}</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveProduct(product)}
                              className="text-left block w-full"
                            >
                              <h3 className="text-base font-semibold text-[#18181B] group-hover:text-[#14532D] transition-colors line-clamp-1">
                                {product.name}
                              </h3>
                            </button>

                            <p className="text-xs text-[#52525B] line-clamp-2 leading-relaxed">
                              {product.description}
                            </p>
                          </div>

                          <div className="space-y-3 pt-2 border-t border-[#E5E3DD]">
                            <div className="flex items-center justify-between gap-2 text-xs text-[#52525B]">
                              <span className="inline-flex items-center gap-1.5 truncate">
                                {product.seafood_state === 'Wet' ? (
                                  <Snowflake className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                ) : product.seafood_state === 'Dry' ? (
                                  <Sun className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                ) : (
                                  <Sprout className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                                )}
                                <span className="truncate">{product.storage_type}</span>
                              </span>
                              <span
                                className={`font-mono tabular-nums shrink-0 ${
                                  product.stock === 0
                                    ? 'text-red-600 font-semibold'
                                    : product.stock <= product.low_stock_threshold
                                    ? 'text-amber-700 font-medium'
                                    : 'text-[#52525B]'
                                }`}
                              >
                                {product.stock > 0 ? `${product.stock} left` : 'Sold out'}
                              </span>
                            </div>

                            {/* Variant selector if multiple packs */}
                            {variants.length > 1 && (
                              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                {variants.map((v, idx) => (
                                  <button
                                    key={v.label}
                                    type="button"
                                    onClick={() =>
                                      setSelectedVariantByProduct((prev) => ({ ...prev, [product.id]: idx }))
                                    }
                                    className={`px-2.5 py-1 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 transition-colors ${
                                      idx === vIdx
                                        ? 'border-[#14532D] bg-[#F0F7F2] text-[#14532D]'
                                        : 'border-[#E5E3DD] bg-white text-[#52525B] hover:text-[#18181B]'
                                    }`}
                                  >
                                    {v.label}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-3 pt-1">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-base font-semibold tabular-nums text-[#18181B]">
                                  ₱{unitPrice.toLocaleString()}
                                </span>
                                {product.compare_at_price && vIdx === 0 && (
                                  <span className="font-mono text-xs tabular-nums text-[#71717A] line-through">
                                    ₱{product.compare_at_price.toLocaleString()}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={product.stock <= 0}
                                onClick={() => handleAddToCart(product, activeVariant.label, unitPrice, 1)}
                                className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:bg-[#E4E4E7] disabled:text-[#71717A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{product.stock > 0 ? 'Add' : 'Out'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Harvest & Cold-Chain Standards */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-[#E5E3DD]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-medium text-[#14532D]">Direct Farm &amp; Coastal Logistics</p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B]">
                    Zero middlemen from greenhouse and day-boat to your kitchen.
                  </h2>
                  <p className="text-sm text-[#52525B] leading-relaxed">
                    Every order splits cleanly across verified partner growers and fisheries. Wet seafood ships in insulated 0–4°C gel-ice liners, hydroponic greens keep living root pods hydrated, and sun-dried Cebu catches arrive double-sealed.
                  </p>
                  <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[#E5E3DD]">
                    <div>
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#18181B]">4</p>
                      <p className="text-xs text-[#52525B]">Regional Guilds</p>
                    </div>
                    <div>
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#18181B]">0–4°C</p>
                      <p className="text-xs text-[#52525B]">Wet Catch Chain</p>
                    </div>
                    <div>
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#18181B]">24h</p>
                      <p className="text-xs text-[#52525B]">Harvest-to-Door</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                      <Snowflake className="w-4 h-4 text-[#0F4C5C]" />
                      <span>Wet Seafood Protocol</span>
                    </div>
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      Whole snapper, tiger prawns, blue crabs, and sashimi tuna belly are packed over food-grade ice packs in leak-proof insulated pouches.
                    </p>
                  </div>
                  <div className="p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                      <Sun className="w-4 h-4 text-amber-700" />
                      <span>Dry Seafood Protocol</span>
                    </div>
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      Bantayan boneless danggit, dried squid, and oak-smoked tinapa are solar-cured on elevated bamboo racks and double vacuum-sealed.
                    </p>
                  </div>
                  <div className="p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                      <Sprout className="w-4 h-4 text-[#14532D]" />
                      <span>Hydroponic Living Greens</span>
                    </div>
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      Butterhead lettuce, kale, and basil grow indoors without soil grit or synthetic pesticides, arriving with intact roots.
                    </p>
                  </div>
                  <div className="p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                      <Truck className="w-4 h-4 text-[#14532D]" />
                      <span>Verified Order Tracking</span>
                    </div>
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      Follow your order from vendor packing through cold-chain dispatch with real-time status updates.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#E5E3DD] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52525B]">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-[#18181B]">Tide &amp; Harvest</p>
            <p>Orchard Fruits · Hydroponic Vegetables · Wet &amp; Dry Coastal Seafood</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => navigateToCategory('All')} className="hover:text-[#18181B]">
              Market Catalog
            </button>
            <button type="button" onClick={() => setView('orders')} className="hover:text-[#18181B]">
              Track Order
            </button>
            <button type="button" onClick={() => setView('vendor')} className="hover:text-[#18181B]">
              Vendor Sales Hub
            </button>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={activeProduct}
        onClose={() => setActiveProduct(null)}
        onAddToCart={handleAddToCart}
        authToken={authToken}
        defaultAuthorName={authUser?.name || ''}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        promoCode={promoCode}
        promoDiscount={promoDiscount}
        freeShipByPromo={freeShipByPromo}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onApplyPromo={(code, discount, freeShip) => {
          setPromoCode(code);
          setPromoDiscount(discount);
          setFreeShipByPromo(freeShip);
        }}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        promoCode={promoCode}
        promoDiscount={promoDiscount}
        freeShipByPromo={freeShipByPromo}
        authToken={authToken}
        defaultName={authUser?.name || ''}
        defaultEmail={authUser?.email || ''}
        onClose={() => setCheckoutOpen(false)}
        onOrderComplete={handleOrderComplete}
        onTrackOrder={(num, em) => {
          setTrackTarget({ orderNumber: num, email: em });
          setView('orders');
        }}
      />
    </div>
  );
}
