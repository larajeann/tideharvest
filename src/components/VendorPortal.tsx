import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  ClipboardList,
  Download,
  LogOut,
  Minus,
  Plus,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuthUser,
  InventoryLog,
  OrderStatus,
  Product,
  ProductCategory,
  VendorAnalytics,
  VendorClaimable,
  VendorOrderItem,
} from '../types';

interface VendorPortalProps {
  authToken: string | null;
  authUser: AuthUser | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onCatalogMutated: () => void;
}

type VendorTab = 'analytics' | 'inventory' | 'orders' | 'ledger';

export function VendorPortal({
  authToken,
  authUser,
  onAuthSuccess,
  onLogout,
  onCatalogMutated,
}: VendorPortalProps) {
  // Onboarding / Auth state
  const [authMode, setAuthMode] = useState<'claim' | 'login' | 'register'>('claim');
  const [claimableVendors, setClaimableVendors] = useState<VendorClaimable[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<number>(0);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [region, setRegion] = useState('Metro Manila');
  const [specialty, setSpecialty] = useState('Fresh Produce & Coastal Seafood');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<VendorTab>('analytics');
  const [analytics, setAnalytics] = useState<VendorAnalytics | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<VendorOrderItem[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dashError, setDashError] = useState('');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // Add Product modal
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    name: '',
    category: 'Wet Seafood' as ProductCategory,
    storageType: 'Cold-Chain 0-4°C',
    origin: '',
    unitLabel: '500g',
    price: '',
    stock: '25',
    lowStockThreshold: '8',
    description: '',
    harvestNote: '',
  });
  const [creatingProduct, setCreatingProduct] = useState(false);

  // Stock adjustment modal
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState('10');
  const [stockNote, setStockNote] = useState('Morning harvest restock');

  const isVendorAuthed = Boolean(authToken && authUser && authUser.role === 'vendor' && authUser.vendorId);

  const loadClaimable = useCallback(async () => {
    try {
      const res = await fetch('/api/vendors/claimable');
      const data = await res.json();
      if (Array.isArray(data.vendors)) {
        setClaimableVendors(data.vendors);
        const firstUnclaimed = data.vendors.find((v: VendorClaimable) => v.claimed_by_user_id === null);
        if (firstUnclaimed) {
          setSelectedVendorId(firstUnclaimed.id);
        } else if (data.vendors.length > 0) {
          setAuthMode('login');
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isVendorAuthed) {
      loadClaimable();
    }
  }, [isVendorAuthed, loadClaimable]);

  const fetchVendorData = useCallback(async () => {
    if (!authToken || !isVendorAuthed) return;
    setLoadingData(true);
    setDashError('');
    try {
      const headers = { Authorization: `Bearer ${authToken}` };
      const [aRes, pRes, oRes, lRes] = await Promise.all([
        fetch('/api/vendor/analytics', { headers }),
        fetch('/api/vendor/products', { headers }),
        fetch('/api/vendor/orders', { headers }),
        fetch('/api/vendor/inventory-logs', { headers }),
      ]);

      if (!aRes.ok || !pRes.ok || !oRes.ok || !lRes.ok) {
        setDashError('Unable to load vendor store metrics.');
        return;
      }

      const [aData, pData, oData, lData] = await Promise.all([
        aRes.json(),
        pRes.json(),
        oRes.json(),
        lRes.json(),
      ]);

      setAnalytics(aData);
      setProducts(pData.products || []);
      setOrders(oData.items || []);
      setLogs(lData.logs || []);
    } catch {
      setDashError('Network error loading vendor dashboard.');
    } finally {
      setLoadingData(false);
    }
  }, [authToken, isVendorAuthed]);

  useEffect(() => {
    fetchVendorData();
  }, [fetchVendorData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      let endpoint = '/api/vendors/claim';
      let payload: Record<string, unknown> = { vendorId: selectedVendorId, email, name, password };

      if (authMode === 'login') {
        endpoint = '/api/auth/login';
        payload = { email, password };
      } else if (authMode === 'register') {
        endpoint = '/api/auth/register';
        payload = { email, name, password, role: 'vendor', storeName, region, specialty };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed');
      } else if (data.user?.role !== 'vendor') {
        setAuthError('This account is a customer account. Please sign in or register with a Vendor Store.');
      } else {
        onAuthSuccess(data.token, data.user);
      }
    } catch {
      setAuthError('Unable to reach server');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleQuickStock = async (productId: number, delta: number, note: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/vendor/products/${productId}/stock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ delta, note }),
    });
    if (res.ok) {
      await fetchVendorData();
      onCatalogMutated();
    } else {
      const data = await res.json().catch(() => ({}));
      setDashError(data.error || 'Failed to adjust stock');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setCreatingProduct(true);
    setDashError('');
    try {
      const res = await fetch('/api/vendor/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: newProd.name,
          category: newProd.category,
          storageType: newProd.storageType,
          origin: newProd.origin,
          unitLabel: newProd.unitLabel,
          price: Number(newProd.price),
          stock: Number(newProd.stock),
          lowStockThreshold: Number(newProd.lowStockThreshold),
          description: newProd.description,
          harvestNote: newProd.harvestNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Could not add product');
      } else {
        setShowAddProduct(false);
        setNewProd({
          name: '',
          category: 'Wet Seafood',
          storageType: 'Cold-Chain 0-4°C',
          origin: '',
          unitLabel: '500g',
          price: '',
          stock: '25',
          lowStockThreshold: '8',
          description: '',
          harvestNote: '',
        });
        await fetchVendorData();
        onCatalogMutated();
      }
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleArchiveProduct = async (productId: number) => {
    if (!authToken) return;
    const res = await fetch(`/api/vendor/products/${productId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      await fetchVendorData();
      onCatalogMutated();
    }
  };

  const handleUpdateFulfillment = async (orderId: number, itemId: number, status: OrderStatus) => {
    if (!authToken) return;
    const res = await fetch(`/api/vendor/orders/${orderId}/items/${itemId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await fetchVendorData();
    }
  };

  const handleExportCsv = async () => {
    if (!authToken) return;
    const res = await fetch('/api/vendor/orders/export.csv', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(authUser?.vendorName || 'vendor').toLowerCase().replace(/\s+/g, '-')}-sales.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Unauthenticated Vendor Onboarding / Login View
  if (!isVendorAuthed) {
    const unclaimedList = claimableVendors.filter((v) => v.claimed_by_user_id === null);

    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-[#14532D]">Vendor Sales &amp; Inventory Hub</p>
            <h1 className="text-3xl font-semibold tracking-tight text-[#18181B]">
              Manage Your Individual Harvest &amp; Catch Sales
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Each vendor operates an isolated store workspace with live revenue analytics, SKU inventory controls, audit ledgers, and direct cold-chain order fulfillment.
            </p>

            <div className="pt-2 space-y-2.5 border-t border-[#E5E3DD]">
              <p className="text-xs font-semibold text-[#18181B]">Marketplace Stores</p>
              {claimableVendors.map((v) => (
                <div key={v.id} className="p-3 rounded-lg bg-white border border-[#E5E3DD] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#18181B] truncate">{v.name}</p>
                    <p className="text-xs text-[#52525B] truncate">
                      {v.region} · {v.product_count} SKUs
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#52525B] shrink-0">
                    {v.claimed_by_user_id === null ? 'Available' : 'Claimed'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 rounded-xl bg-white border border-[#E5E3DD] space-y-6">
            <div className="flex flex-wrap gap-1 p-1 bg-[#F2F0EC] rounded-lg">
              {unclaimedList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('claim');
                    setAuthError('');
                  }}
                  className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    authMode === 'claim' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Claim Store
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  authMode === 'login' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Vendor Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  authMode === 'register' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Open New Store
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'claim' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Select Marketplace Store to Claim</label>
                  <select
                    value={selectedVendorId}
                    onChange={(e) => setSelectedVendorId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                  >
                    {unclaimedList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.region})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-[#52525B] pt-1">
                    Set your owner credentials below to claim this store and inspect its live orders and inventory.
                  </p>
                </div>
              )}

              {authMode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-[#52525B]">Store Name</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Batangas Coastal Farms"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Origin Region</span>
                    <input
                      type="text"
                      required
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#52525B]">Primary Specialty</span>
                    <input
                      type="text"
                      required
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                    />
                  </label>
                </div>
              )}

              {authMode !== 'login' && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Manager Full Name</span>
                  <input
                    type="text"
                    required
                    placeholder="Elena Bautista"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Email Address</span>
                <input
                  type="email"
                  required
                  placeholder="vendor@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Password (min 8 characters)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                />
              </label>

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{authError}</div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-11 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {authLoading
                  ? 'Signing in…'
                  : authMode === 'claim'
                  ? 'Claim Store & Open Dashboard'
                  : authMode === 'register'
                  ? 'Create Vendor Store'
                  : 'Sign In to Vendor Hub'}
              </button>
            </form>
          </div>
        </div>
      </section>
    );
  }

  const daily = analytics?.dailyRevenue || [];
  const maxDailyRev = Math.max(1, ...daily.map((d) => d.revenue));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation (240px on desktop) */}
        <aside className="lg:w-60 shrink-0 space-y-4">
          <div className="p-4 rounded-xl bg-white border border-[#E5E3DD] space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#14532D] font-medium">
              <Store className="w-4 h-4" />
              <span>Vendor Workspace</span>
            </div>
            <p className="text-base font-semibold text-[#18181B] truncate">{authUser?.vendorName}</p>
            <p className="text-xs text-[#52525B] truncate">{authUser?.email}</p>
          </div>

          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {[
              { id: 'analytics' as const, label: 'Sales Analytics', icon: BarChart3 },
              { id: 'inventory' as const, label: 'Products & Stock', icon: Boxes },
              { id: 'orders' as const, label: 'Orders & Dispatch', icon: ClipboardList },
              { id: 'ledger' as const, label: 'Inventory Ledger', icon: Store },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[42px] ${
                    active
                      ? 'bg-[#14532D] text-white'
                      : 'bg-white border border-[#E5E3DD] text-[#3F3F46] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center lg:justify-start gap-2 px-3.5 py-2.5 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-xs font-medium text-[#52525B] hover:text-[#18181B]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Top Breadcrumb + Primary Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E3DD]">
            <div>
              <p className="text-xs text-[#52525B]">
                Vendor Hub / {authUser?.vendorName} /{' '}
                <span className="text-[#18181B] font-medium capitalize">{activeTab}</span>
              </p>
              <h1 className="text-2xl font-semibold text-[#18181B] mt-0.5">
                {activeTab === 'analytics' && 'Individual Store Sales Performance'}
                {activeTab === 'inventory' && 'Catalog & Live Inventory Control'}
                {activeTab === 'orders' && 'Customer Orders & Fulfillment'}
                {activeTab === 'ledger' && 'Stock Movement Audit Ledger'}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-xs font-medium text-[#18181B] flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddProduct(true)}
                className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>
          </div>

          {dashError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{dashError}</div>
          )}

          {loadingData && !analytics ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-white border border-[#E5E3DD] animate-pulse" />
              ))}
            </div>
          ) : null}

          {/* TAB 1: ANALYTICS */}
          {activeTab === 'analytics' && analytics && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-white border border-[#E5E3DD] space-y-1">
                  <p className="text-xs text-[#52525B]">Store Revenue</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#18181B]">
                    ₱{analytics.summary.total_revenue.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#52525B]">Across {analytics.summary.order_count} orders</p>
                </div>
                <div className="p-4 rounded-xl bg-white border border-[#E5E3DD] space-y-1">
                  <p className="text-xs text-[#52525B]">Units Sold</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#18181B]">
                    {analytics.summary.units_sold.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#52525B]">
                    Avg order ₱{analytics.summary.avg_order_value.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-white border border-[#E5E3DD] space-y-1">
                  <p className="text-xs text-[#52525B]">Live Units in Stock</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#18181B]">
                    {analytics.summary.total_units_in_stock.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#52525B]">{analytics.summary.active_skus} active SKUs</p>
                </div>
                <div className="p-4 rounded-xl bg-white border border-[#E5E3DD] space-y-1">
                  <p className="text-xs text-[#52525B]">Low-Stock Alerts</p>
                  <p
                    className={`text-2xl font-mono font-semibold tabular-nums ${
                      analytics.summary.low_stock_count > 0 ? 'text-amber-700' : 'text-[#14532D]'
                    }`}
                  >
                    {analytics.summary.low_stock_count}
                  </p>
                  <p className="text-xs text-[#52525B]">
                    {analytics.summary.low_stock_count > 0 ? 'Requires restock' : 'All SKUs healthy'}
                  </p>
                </div>
              </div>

              {/* Daily Revenue SVG Bar Chart + Category Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-[#18181B]">Daily Sales Revenue</h2>
                      <p className="text-xs text-[#52525B]">Recent order days attributed to your vendor SKUs</p>
                    </div>
                    {hoveredDayIdx !== null && daily[hoveredDayIdx] && (
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="text-[#52525B]">{daily[hoveredDayIdx].day} · </span>
                        <span className="font-semibold text-[#14532D]">
                          ₱{daily[hoveredDayIdx].revenue.toLocaleString()} ({daily[hoveredDayIdx].units} units)
                        </span>
                      </div>
                    )}
                  </div>

                  {daily.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#52525B]">
                      No sales recorded yet. Orders placed in the storefront will chart here immediately.
                    </div>
                  ) : (
                    <div className="pt-2">
                      <div className="h-52 flex items-end gap-2 sm:gap-3 border-b border-[#E5E3DD] pb-2">
                        {daily.map((d, idx) => {
                          const pct = Math.max(8, Math.round((d.revenue / maxDailyRev) * 100));
                          const active = hoveredDayIdx === idx;
                          return (
                            <div
                              key={d.day}
                              onMouseEnter={() => setHoveredDayIdx(idx)}
                              onMouseLeave={() => setHoveredDayIdx(null)}
                              className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
                            >
                              <span className="text-[11px] font-mono tabular-nums text-[#52525B] opacity-0 group-hover:opacity-100 transition-opacity">
                                ₱{d.revenue.toLocaleString()}
                              </span>
                              <div
                                className={`w-full max-w-[44px] rounded-t-md transition-colors ${
                                  active ? 'bg-[#0F3F22]' : 'bg-[#14532D]/85'
                                }`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex gap-2 sm:gap-3 pt-2">
                        {daily.map((d) => (
                          <div key={d.day} className="flex-1 text-center text-[11px] font-mono text-[#71717A] truncate">
                            {d.day.slice(5)}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-4">
                  <h2 className="text-sm font-semibold text-[#18181B]">Category Mix</h2>
                  {analytics.categoryBreakdown.length === 0 ? (
                    <p className="text-xs text-[#52525B]">No category sales data yet.</p>
                  ) : (
                    <div className="space-y-3.5">
                      {analytics.categoryBreakdown.map((cat) => {
                        const share = analytics.summary.total_revenue
                          ? Math.round((cat.revenue / analytics.summary.total_revenue) * 100)
                          : 0;
                        return (
                          <div key={cat.category} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#18181B]">{cat.category}</span>
                              <span className="font-mono tabular-nums text-[#52525B]">
                                ₱{cat.revenue.toLocaleString()} ({share}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#F2F0EC] overflow-hidden">
                              <div className="h-full bg-[#14532D]" style={{ width: `${share}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Top Performing SKUs */}
              <div className="p-5 rounded-xl bg-white border border-[#E5E3DD] space-y-4">
                <h2 className="text-sm font-semibold text-[#18181B]">SKU Performance Breakdown</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-[#E5E3DD] text-xs text-[#52525B]">
                        <th className="py-2.5 pr-4 font-medium">SKU</th>
                        <th className="py-2.5 pr-4 font-medium">Product</th>
                        <th className="py-2.5 pr-4 font-medium">Category</th>
                        <th className="py-2.5 pr-4 text-right font-medium">Stock</th>
                        <th className="py-2.5 pr-4 text-right font-medium">Units Sold</th>
                        <th className="py-2.5 text-right font-medium">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DD]">
                      {analytics.topProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-2.5 pr-4 font-mono text-xs text-[#52525B]">{p.sku}</td>
                          <td className="py-2.5 pr-4 font-medium text-[#18181B]">{p.name}</td>
                          <td className="py-2.5 pr-4 text-xs text-[#52525B]">{p.category}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                            <span className={p.stock <= p.low_stock_threshold ? 'text-amber-700 font-semibold' : 'text-[#18181B]'}>
                              {p.stock}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{p.units_sold}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#18181B]">
                            ₱{p.revenue.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              {products.some((p) => p.stock <= p.low_stock_threshold) && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    One or more SKUs are at or below their low-stock threshold. Use quick restock controls below to keep cold-chain stock available.
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-white border border-[#E5E3DD] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-xs text-[#52525B]">
                        <th className="py-3 px-4 font-medium">Product / SKU</th>
                        <th className="py-3 px-4 font-medium">Category &amp; Storage</th>
                        <th className="py-3 px-4 text-right font-medium">Unit Price</th>
                        <th className="py-3 px-4 text-right font-medium">Stock</th>
                        <th className="py-3 px-4 text-right font-medium">Quick Adjust</th>
                        <th className="py-3 px-4 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DD]">
                      {products.map((p) => {
                        const isLow = p.stock <= p.low_stock_threshold;
                        return (
                          <tr key={p.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#18181B]">{p.name}</p>
                              <p className="text-xs font-mono text-[#52525B]">
                                {p.sku} · {p.unit_label}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#52525B]">
                              <p className="text-[#18181B] font-medium">{p.category}</p>
                              <p>{p.storage_type}</p>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                              ₱{p.price.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              <span className={isLow ? 'text-amber-700 font-semibold' : 'text-[#14532D] font-semibold'}>
                                {p.stock}
                              </span>
                              <span className="text-xs text-[#71717A] block">min {p.low_stock_threshold}</span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  title="Decrease by 1"
                                  disabled={p.stock <= 0}
                                  onClick={() => handleQuickStock(p.id, -1, 'Manual -1 adjustment')}
                                  className="w-8 h-8 rounded-md border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] disabled:opacity-40 flex items-center justify-center"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickStock(p.id, 10, 'Quick +10 harvest restock')}
                                  className="h-8 px-2.5 rounded-md border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] font-mono text-xs font-medium"
                                >
                                  +10
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStockTarget(p);
                                    setStockDelta('20');
                                    setStockNote('Fresh batch restock');
                                  }}
                                  className="h-8 px-2.5 rounded-md border border-[#E5E3DD] bg-white hover:bg-[#F2F0EC] text-xs font-medium"
                                >
                                  Adjust
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                aria-label={`Archive ${p.name}`}
                                onClick={() => handleArchiveProduct(p.id)}
                                className="p-2 text-[#71717A] hover:text-red-600 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ORDERS */}
          {activeTab === 'orders' && (
            <div className="rounded-xl bg-white border border-[#E5E3DD] overflow-hidden">
              {orders.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#52525B]">
                  No orders received for your store yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-xs text-[#52525B]">
                        <th className="py-3 px-4 font-medium">Order</th>
                        <th className="py-3 px-4 font-medium">Customer &amp; Window</th>
                        <th className="py-3 px-4 font-medium">Item / Pack</th>
                        <th className="py-3 px-4 text-right font-medium">Line Total</th>
                        <th className="py-3 px-4 font-medium">Fulfillment Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DD]">
                      {orders.map((item) => (
                        <tr key={item.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4">
                            <p className="font-mono text-xs font-semibold text-[#14532D]">{item.order_number}</p>
                            <p className="text-xs text-[#71717A] uppercase">{item.payment_method}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#18181B]">{item.customer_name}</p>
                            <p className="text-xs text-[#52525B]">
                              {item.city} · {item.delivery_window}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#18181B]">{item.product_name}</p>
                            <p className="text-xs text-[#52525B]">
                              {item.variant_label} × <span className="font-mono">{item.quantity}</span>
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                            ₱{item.line_total.toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={item.fulfillment_status}
                              onChange={(e) =>
                                handleUpdateFulfillment(item.order_id, item.id, e.target.value as OrderStatus)
                              }
                              aria-label={`Fulfillment status for ${item.order_number}`}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#E5E3DD] bg-white focus:outline-none focus:border-[#14532D]"
                            >
                              <option value="Confirmed">Confirmed</option>
                              <option value="Packing">Packing</option>
                              <option value="Dispatched">Dispatched</option>
                              <option value="Delivered">Delivered</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: INVENTORY AUDIT LEDGER */}
          {activeTab === 'ledger' && (
            <div className="rounded-xl bg-white border border-[#E5E3DD] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-xs text-[#52525B]">
                      <th className="py-3 px-4 font-medium">Timestamp</th>
                      <th className="py-3 px-4 font-medium">Product</th>
                      <th className="py-3 px-4 font-medium">Reason</th>
                      <th className="py-3 px-4 text-right font-medium">Delta</th>
                      <th className="py-3 px-4 text-right font-medium">Balance</th>
                      <th className="py-3 px-4 font-medium">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E3DD]">
                    {logs.map((l) => (
                      <tr key={l.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 px-4 font-mono text-xs text-[#52525B] whitespace-nowrap">
                          {l.created_at.slice(0, 16)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-medium text-[#18181B]">{l.product_name}</span>
                          <span className="block font-mono text-xs text-[#71717A]">{l.sku}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#52525B] capitalize">
                          {l.reason.replace(/_/g, ' ')}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                            l.change_qty > 0 ? 'text-[#14532D]' : 'text-amber-700'
                          }`}
                        >
                          {l.change_qty > 0 ? `+${l.change_qty}` : l.change_qty}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#18181B]">
                          {l.resulting_stock}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#52525B]">{l.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Product Modal */}
      {showAddProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white rounded-xl border border-[#E5E3DD] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E3DD]">
              <h3 className="text-base font-semibold text-[#18181B]">Add New Harvest / Catch SKU</h3>
              <button type="button" onClick={() => setShowAddProduct(false)} className="p-1.5 rounded-lg hover:bg-[#F2F0EC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Product Name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fresh Mindoro Lapu-Lapu"
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] focus:outline-none focus:border-[#14532D]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Category</span>
                  <select
                    value={newProd.category}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setNewProd({
                        ...newProd,
                        category: cat,
                        storageType:
                          cat === 'Wet Seafood'
                            ? 'Cold-Chain 0-4°C'
                            : cat === 'Dry Seafood'
                            ? 'Ambient Sun-Cured'
                            : 'Chilled Crisper 4-8°C',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-white"
                  >
                    <option value="Fruits">Fruits</option>
                    <option value="Vegetables">Vegetables</option>
                    <option value="Wet Seafood">Wet Seafood</option>
                    <option value="Dry Seafood">Dry Seafood</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Storage Requirement</span>
                  <select
                    value={newProd.storageType}
                    onChange={(e) => setNewProd({ ...newProd, storageType: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-white"
                  >
                    <option value="Cold-Chain 0-4°C">Cold-Chain 0-4°C</option>
                    <option value="Chilled Crisper 4-8°C">Chilled Crisper 4-8°C</option>
                    <option value="Ambient Sun-Cured">Ambient Sun-Cured</option>
                    <option value="Freezer -18°C">Freezer -18°C</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Origin</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Puerto Galera"
                    value={newProd.origin}
                    onChange={(e) => setNewProd({ ...newProd, origin: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Pack Unit Label</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 500g pack"
                    value={newProd.unitLabel}
                    onChange={(e) => setNewProd({ ...newProd, unitLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Price (₱)</span>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newProd.price}
                    onChange={(e) => setNewProd({ ...newProd, price: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Opening Stock</span>
                  <input
                    type="number"
                    required
                    min={0}
                    value={newProd.stock}
                    onChange={(e) => setNewProd({ ...newProd, stock: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52525B]">Low Alert</span>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newProd.lowStockThreshold}
                    onChange={(e) => setNewProd({ ...newProd, lowStockThreshold: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Description</span>
                <textarea
                  rows={2}
                  value={newProd.description}
                  onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                  placeholder="Freshness, texture, or preparation highlights…"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD]"
                />
              </label>

              <button
                type="submit"
                disabled={creatingProduct}
                className="w-full h-11 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold"
              >
                {creatingProduct ? 'Publishing SKU…' : 'Publish to Marketplace'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Custom Stock Adjustment Modal */}
      {stockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#E5E3DD] shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#18181B]">Adjust Stock · {stockTarget.sku}</h3>
              <button type="button" onClick={() => setStockTarget(null)} className="p-1 rounded hover:bg-[#F2F0EC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#52525B]">
              {stockTarget.name} (Current: <span className="font-mono font-semibold">{stockTarget.stock}</span>)
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await handleQuickStock(stockTarget.id, Number(stockDelta), stockNote);
                setStockTarget(null);
              }}
              className="space-y-3"
            >
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Quantity Change (positive to restock, negative to deduct)</span>
                <input
                  type="number"
                  required
                  value={stockDelta}
                  onChange={(e) => setStockDelta(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#52525B]">Audit Note</span>
                <input
                  type="text"
                  required
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD]"
                />
              </label>
              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold"
              >
                Save Inventory Adjustment
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
