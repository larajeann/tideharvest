import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import { db, hashPassword, initDatabase, verifyPassword } from './server/db.ts';

initDatabase();

interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'customer' | 'vendor';
  vendorId: number | null;
  vendorName: string | null;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const PROMO_CODES: Record<string, { type: 'percent' | 'freeship'; value: number; minSubtotal: number; label: string }> = {
  HARVEST10: { type: 'percent', value: 10, minSubtotal: 500, label: '10% Off Fresh Market Order' },
  SEAFOOD15: { type: 'percent', value: 15, minSubtotal: 1200, label: '15% Off Coastal Catch Orders ₱1,200+' },
  FREESHIP: { type: 'freeship', value: 0, minSubtotal: 0, label: 'Complimentary Cold-Chain Delivery' },
};

function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return token;
}

function getUserByToken(token: string): AuthUser | null {
  const row = db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.vendor_id, v.name as vendor_name, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN vendors v ON v.id = u.vendor_id
    WHERE s.token = ?
  `).get(token) as {
    id: number;
    email: string;
    name: string;
    role: 'customer' | 'vendor';
    vendor_id: number | null;
    vendor_name: string | null;
    expires_at: string;
  } | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    vendorId: row.vendor_id,
    vendorName: row.vendor_name,
  };
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      const user = getUserByToken(token);
      if (user) req.user = user;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice(7).trim();
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  req.user = user;
  next();
}

function requireVendor(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== 'vendor' || !req.user.vendorId) {
      res.status(403).json({ error: 'Vendor store access required' });
      return;
    }
    next();
  });
}

function isValidLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function sanitizeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Public Catalog
  app.get('/api/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const seafoodState = typeof req.query.seafoodState === 'string' ? req.query.seafoodState.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'featured';
    const inStockOnly = req.query.inStockOnly === 'true';

    const where: string[] = ['p.is_active = 1'];
    const params: unknown[] = [];

    if (category && category !== 'All') {
      if (category === 'Seafood') {
        where.push(`p.category IN ('Wet Seafood', 'Dry Seafood')`);
      } else {
        where.push('p.category = ?');
        params.push(category);
      }
    }

    if (seafoodState && (seafoodState === 'Wet' || seafoodState === 'Dry')) {
      where.push('p.seafood_state = ?');
      params.push(seafoodState);
    }

    if (inStockOnly) {
      where.push('p.stock > 0');
    }

    if (search) {
      where.push('(p.name LIKE ? OR p.origin LIKE ? OR p.description LIKE ? OR v.name LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    let orderBy = 'p.is_featured DESC, p.id ASC';
    if (sort === 'price_asc') orderBy = 'p.price ASC';
    else if (sort === 'price_desc') orderBy = 'p.price DESC';
    else if (sort === 'name_asc') orderBy = 'p.name ASC';
    else if (sort === 'stock_desc') orderBy = 'p.stock DESC';

    const rows = db.prepare(`
      SELECT
        p.*,
        v.name as vendor_name,
        v.region as vendor_region,
        COALESCE((SELECT AVG(rating) FROM reviews r WHERE r.product_id = p.id), 5.0) as avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) as review_count
      FROM products p
      JOIN vendors v ON v.id = p.vendor_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}
    `).all(...params) as Array<Record<string, unknown>>;

    const formatted = rows.map((r) => ({
      ...r,
      variants: JSON.parse(String(r.variants_json || '[]')),
      avg_rating: Number(Number(r.avg_rating || 5).toFixed(1)),
    }));

    res.json({ products: formatted });
  });

  app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID' });
      return;
    }

    const row = db.prepare(`
      SELECT p.*, v.name as vendor_name, v.region as vendor_region, v.specialty as vendor_specialty
      FROM products p
      JOIN vendors v ON v.id = p.vendor_id
      WHERE p.id = ? AND p.is_active = 1
    `).get(id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const reviews = db.prepare(`
      SELECT id, author_name, rating, comment, verified_purchase, created_at
      FROM reviews
      WHERE product_id = ?
      ORDER BY id DESC
    `).all(id);

    res.json({
      product: {
        ...row,
        variants: JSON.parse(String(row.variants_json || '[]')),
      },
      reviews,
    });
  });

  app.post('/api/products/:id/reviews', optionalAuth, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID' });
      return;
    }

    const authorName = typeof req.body.authorName === 'string' ? req.body.authorName.trim() : req.user?.name || '';
    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';

    if (!authorName || authorName.length < 2 || authorName.length > 60) {
      res.status(400).json({ error: 'Please enter your name (2–60 characters)' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5' });
      return;
    }
    if (!comment || comment.length < 5 || comment.length > 400) {
      res.status(400).json({ error: 'Review comment must be 5–400 characters' });
      return;
    }

    const exists = db.prepare('SELECT id FROM products WHERE id = ? AND is_active = 1').get(productId);
    if (!exists) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const result = db.prepare(`
      INSERT INTO reviews (product_id, author_name, rating, comment, verified_purchase)
      VALUES (?, ?, ?, ?, ?)
    `).run(productId, authorName, rating, comment, req.user ? 1 : 0);

    const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ review: created });
  });

  // Promo code validation
  app.post('/api/promo/validate', (req, res) => {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const subtotal = Number(req.body.subtotal || 0);
    const promo = PROMO_CODES[code];

    if (!promo) {
      res.status(404).json({ error: 'Promo code not recognized. Try HARVEST10, SEAFOOD15, or FREESHIP.' });
      return;
    }
    if (subtotal < promo.minSubtotal) {
      res.status(400).json({ error: `Minimum subtotal of ₱${promo.minSubtotal.toLocaleString()} required for ${code}` });
      return;
    }

    res.json({ code, ...promo });
  });

  // Checkout & Atomic Inventory Deduction
  app.post('/api/checkout', optionalAuth, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim().toLowerCase() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const deliveryAddress = typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const postalCode = typeof body.postalCode === 'string' ? body.postalCode.trim() : '';
    const deliveryWindow = typeof body.deliveryWindow === 'string' ? body.deliveryWindow.trim() : '';
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim() : '';
    const promoCodeInput = typeof body.promoCode === 'string' ? body.promoCode.trim().toUpperCase() : '';
    const paymentDetails = body.paymentDetails || {};
    const items = Array.isArray(body.items) ? body.items : [];

    if (!customerName || customerName.length < 2) {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }
    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      res.status(400).json({ error: 'Valid email address is required' });
      return;
    }
    if (!customerPhone || customerPhone.replace(/\D/g, '').length < 9) {
      res.status(400).json({ error: 'Valid mobile phone number is required' });
      return;
    }
    if (!deliveryAddress || !city || !postalCode) {
      res.status(400).json({ error: 'Complete delivery address, city, and postal code are required' });
      return;
    }
    if (!deliveryWindow) {
      res.status(400).json({ error: 'Please select a cold-chain delivery window' });
      return;
    }
    if (!['card', 'gcash', 'maya', 'cod'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Unsupported payment method' });
      return;
    }
    if (items.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty' });
      return;
    }

    // Payment Gateway Verification
    let paymentReference = '';
    let paymentStatus: 'paid' | 'pending_cod' = 'paid';

    if (paymentMethod === 'card') {
      const cardNumber = typeof paymentDetails.cardNumber === 'string' ? paymentDetails.cardNumber : '';
      const expiry = typeof paymentDetails.expiry === 'string' ? paymentDetails.expiry.trim() : '';
      const cvv = typeof paymentDetails.cvv === 'string' ? paymentDetails.cvv.trim() : '';
      const cardHolder = typeof paymentDetails.cardHolder === 'string' ? paymentDetails.cardHolder.trim() : '';
      if (!cardHolder || !isValidLuhn(cardNumber)) {
        res.status(400).json({ error: 'Card number failed gateway validation. Please check card digits.' });
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        res.status(400).json({ error: 'Invalid card expiry (expected MM/YY)' });
        return;
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        res.status(400).json({ error: 'Invalid card security code (CVV)' });
        return;
      }
      const last4 = cardNumber.replace(/\D/g, '').slice(-4);
      paymentReference = `CARD-${last4}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (paymentMethod === 'gcash' || paymentMethod === 'maya') {
      const walletPhone = typeof paymentDetails.walletPhone === 'string' ? paymentDetails.walletPhone.replace(/\D/g, '') : '';
      const otp = typeof paymentDetails.otp === 'string' ? paymentDetails.otp.trim() : '';
      if (walletPhone.length < 10) {
        res.status(400).json({ error: `Enter a valid ${paymentMethod.toUpperCase()} mobile number` });
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        res.status(400).json({ error: 'Enter the 6-digit e-wallet verification OTP' });
        return;
      }
      const prefix = paymentMethod === 'gcash' ? 'GC' : 'MY';
      paymentReference = `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    } else {
      paymentStatus = 'pending_cod';
      paymentReference = `COD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }

    try {
      const checkoutResult = db.transaction(() => {
        let subtotal = 0;
        const resolvedItems: Array<{
          productId: number;
          vendorId: number;
          productName: string;
          sku: string;
          category: string;
          seafoodState: string;
          variantLabel: string;
          unitPrice: number;
          quantity: number;
          lineTotal: number;
          newStock: number;
        }> = [];

        const getProductStmt = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1');
        const decrementStockStmt = db.prepare(`
          UPDATE products
          SET stock = stock - ?, updated_at = datetime('now')
          WHERE id = ? AND stock >= ?
        `);

        // Aggregate requested qty per productId so variant lines share exact inventory pool safely
        const requestedByProduct = new Map<number, number>();
        for (const rawItem of items) {
          const pid = Number(rawItem.productId);
          const qty = Number(rawItem.quantity);
          if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 100) {
            throw new Error('VALIDATION:Invalid cart item quantity');
          }
          requestedByProduct.set(pid, (requestedByProduct.get(pid) || 0) + qty);
        }

        for (const [pid, totalQty] of requestedByProduct.entries()) {
          const prod = getProductStmt.get(pid) as { stock: number; name: string } | undefined;
          if (!prod) {
            throw new Error(`NOT_FOUND:Product #${pid} is no longer available`);
          }
          if (prod.stock < totalQty) {
            throw new Error(`STOCK:${prod.name} only has ${prod.stock} unit(s) left in stock`);
          }
        }

        for (const rawItem of items) {
          const pid = Number(rawItem.productId);
          const qty = Number(rawItem.quantity);
          const requestedVariant = typeof rawItem.variantLabel === 'string' ? rawItem.variantLabel.trim() : '';

          const prod = getProductStmt.get(pid) as {
            id: number;
            vendor_id: number;
            name: string;
            sku: string;
            category: string;
            seafood_state: string;
            price: number;
            variants_json: string;
            stock: number;
          };

          const variants = JSON.parse(prod.variants_json || '[]') as Array<{ label: string; multiplier: number }>;
          const matchedVariant = variants.find((v) => v.label === requestedVariant) || variants[0] || { label: 'Standard', multiplier: 1 };
          const unitPrice = Math.round(prod.price * matchedVariant.multiplier);
          const lineTotal = unitPrice * qty;
          subtotal += lineTotal;

          const updateRes = decrementStockStmt.run(qty, pid, qty);
          if (updateRes.changes === 0) {
            throw new Error(`STOCK:Insufficient inventory for ${prod.name}`);
          }

          const updatedRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(pid) as { stock: number };
          resolvedItems.push({
            productId: prod.id,
            vendorId: prod.vendor_id,
            productName: prod.name,
            sku: prod.sku,
            category: prod.category,
            seafoodState: prod.seafood_state,
            variantLabel: matchedVariant.label,
            unitPrice,
            quantity: qty,
            lineTotal,
            newStock: updatedRow.stock,
          });
        }

        let discountAmount = 0;
        let appliedPromo: string | null = null;
        let freeShippingPromo = false;

        if (promoCodeInput && PROMO_CODES[promoCodeInput]) {
          const promo = PROMO_CODES[promoCodeInput];
          if (subtotal >= promo.minSubtotal) {
            appliedPromo = promoCodeInput;
            if (promo.type === 'percent') {
              discountAmount = Math.round((subtotal * promo.value) / 100);
            } else if (promo.type === 'freeship') {
              freeShippingPromo = true;
            }
          }
        }

        const isExpress = deliveryWindow.toLowerCase().includes('express');
        const baseShipping = isExpress ? 180 : 120;
        const shippingFee = freeShippingPromo || (subtotal >= 1500 && !isExpress) ? 0 : baseShipping;
        const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

        const nextSeq = ((db.prepare('SELECT MAX(id) as maxId FROM orders').get() as { maxId: number | null }).maxId || 0) + 1001;
        const orderNumber = `TH-${nextSeq}`;

        const orderRes = db.prepare(`
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            delivery_address, city, postal_code, delivery_window,
            payment_method, payment_status, payment_reference, promo_code,
            subtotal, discount_amount, shipping_fee, total_amount, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed')
        `).run(
          orderNumber,
          req.user?.id || null,
          customerName,
          customerEmail,
          customerPhone,
          deliveryAddress,
          city,
          postalCode,
          deliveryWindow,
          paymentMethod,
          paymentStatus,
          paymentReference,
          appliedPromo,
          subtotal,
          discountAmount,
          shippingFee,
          totalAmount
        );

        const orderId = Number(orderRes.lastInsertRowid);

        const insertItem = db.prepare(`
          INSERT INTO order_items (
            order_id, product_id, vendor_id, product_name, sku, category, seafood_state,
            variant_label, unit_price, quantity, line_total, fulfillment_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed')
        `);

        const insertInvLog = db.prepare(`
          INSERT INTO inventory_logs (
            product_id, vendor_id, change_qty, resulting_stock, reason, reference_id, note
          ) VALUES (?, ?, ?, ?, 'sale_deduction', ?, ?)
        `);

        for (const item of resolvedItems) {
          insertItem.run(
            orderId,
            item.productId,
            item.vendorId,
            item.productName,
            item.sku,
            item.category,
            item.seafoodState,
            item.variantLabel,
            item.unitPrice,
            item.quantity,
            item.lineTotal
          );

          insertInvLog.run(
            item.productId,
            item.vendorId,
            -item.quantity,
            item.newStock,
            orderNumber,
            `Order ${orderNumber} (${item.variantLabel} × ${item.quantity})`
          );
        }

        const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

        return { order: orderRow, items: orderItems };
      })();

      res.status(201).json(checkoutResult);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed';
      if (msg.startsWith('STOCK:')) {
        res.status(409).json({ error: msg.slice(6) });
        return;
      }
      if (msg.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: msg.slice(10) });
        return;
      }
      if (msg.startsWith('VALIDATION:')) {
        res.status(400).json({ error: msg.slice(11) });
        return;
      }
      console.error('Checkout error:', err);
      res.status(500).json({ error: 'Unable to process checkout right now' });
    }
  });

  // Order Tracking (requires matching email or signed-in owner)
  app.get('/api/orders/track/:orderNumber', optionalAuth, (req: AuthedRequest, res) => {
    const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
    const emailQuery = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';

    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as {
      id: number;
      user_id: number | null;
      customer_email: string;
    } | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found. Check your order code (e.g. TH-1001).' });
      return;
    }

    const isOwner = req.user && order.user_id && req.user.id === order.user_id;
    const emailMatches = emailQuery && order.customer_email.toLowerCase() === emailQuery;

    if (!isOwner && !emailMatches) {
      res.status(403).json({ error: 'Please enter the customer email address used on this order to verify access.' });
      return;
    }

    const items = db.prepare(`
      SELECT oi.*, v.name as vendor_name
      FROM order_items oi
      JOIN vendors v ON v.id = oi.vendor_id
      WHERE oi.order_id = ?
    `).all(order.id);

    res.json({ order, items });
  });

  app.get('/api/orders/mine', requireAuth, (req: AuthedRequest, res) => {
    const orders = db.prepare(`
      SELECT * FROM orders
      WHERE user_id = ? OR LOWER(customer_email) = LOWER(?)
      ORDER BY id DESC
      LIMIT 25
    `).all(req.user!.id, req.user!.email) as Array<{ id: number }>;

    const enriched = orders.map((o) => ({
      ...o,
      items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
    }));

    res.json({ orders: enriched });
  });

  // Authentication & Vendor Onboarding
  app.post('/api/auth/register', (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const role = req.body.role === 'vendor' ? 'vendor' : 'customer';
    const storeName = typeof req.body.storeName === 'string' ? req.body.storeName.trim() : '';
    const region = typeof req.body.region === 'string' ? req.body.region.trim() : 'Metro Manila';
    const specialty = typeof req.body.specialty === 'string' ? req.body.specialty.trim() : 'Fresh produce & seafood';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }
    if (role === 'vendor' && storeName.length < 3) {
      res.status(400).json({ error: 'Vendor store name must be at least 3 characters' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = hashPassword(password);

    const created = db.transaction(() => {
      let vendorId: number | null = null;
      let vendorName: string | null = null;

      if (role === 'vendor') {
        const baseSlug = slugify(storeName) || 'vendor-store';
        const uniqueSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
        const vRes = db.prepare(`
          INSERT INTO vendors (name, slug, region, specialty)
          VALUES (?, ?, ?, ?)
        `).run(storeName, uniqueSlug, region, specialty);
        vendorId = Number(vRes.lastInsertRowid);
        vendorName = storeName;
      }

      const uRes = db.prepare(`
        INSERT INTO users (email, name, password_hash, role, vendor_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(email, name, passwordHash, role, vendorId);

      const userId = Number(uRes.lastInsertRowid);
      if (vendorId) {
        db.prepare('UPDATE vendors SET claimed_by_user_id = ? WHERE id = ?').run(userId, vendorId);
      }

      const token = createSession(userId);
      return {
        token,
        user: { id: userId, email, name, role, vendorId, vendorName },
      };
    })();

    res.status(201).json(created);
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const row = db.prepare(`
      SELECT u.*, v.name as vendor_name
      FROM users u
      LEFT JOIN vendors v ON v.id = u.vendor_id
      WHERE u.email = ?
    `).get(email) as {
      id: number;
      email: string;
      name: string;
      password_hash: string;
      role: 'customer' | 'vendor';
      vendor_id: number | null;
      vendor_name: string | null;
    } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = createSession(row.id);
    res.json({
      token,
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        vendorId: row.vendor_id,
        vendorName: row.vendor_name,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const token = req.headers.authorization?.slice(7).trim();
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // First-run Vendor Store Claiming (allows claiming an unclaimed seeded vendor store securely)
  app.get('/api/vendors/claimable', (_req, res) => {
    const vendors = db.prepare(`
      SELECT v.id, v.name, v.region, v.specialty, v.claimed_by_user_id,
        (SELECT COUNT(*) FROM products p WHERE p.vendor_id = v.id AND p.is_active = 1) as product_count
      FROM vendors v
      ORDER BY v.id ASC
    `).all();
    res.json({ vendors });
  });

  app.post('/api/vendors/claim', (req, res) => {
    const vendorId = Number(req.body.vendorId);
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!Number.isInteger(vendorId) || vendorId <= 0) {
      res.status(400).json({ error: 'Select a valid vendor store' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Manager name is required' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }

    try {
      const result = db.transaction(() => {
        const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId) as {
          id: number;
          name: string;
          claimed_by_user_id: number | null;
        } | undefined;

        if (!vendor) {
          throw new Error('NOT_FOUND:Vendor store not found');
        }
        if (vendor.claimed_by_user_id !== null) {
          throw new Error('CONFLICT:This vendor store has already been claimed. Please sign in with its owner credentials.');
        }

        const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existingUser) {
          throw new Error('CONFLICT:An account with this email already exists');
        }

        const passwordHash = hashPassword(password);
        const uRes = db.prepare(`
          INSERT INTO users (email, name, password_hash, role, vendor_id)
          VALUES (?, ?, ?, 'vendor', ?)
        `).run(email, name, passwordHash, vendor.id);

        const userId = Number(uRes.lastInsertRowid);
        const claimRes = db.prepare(`
          UPDATE vendors SET claimed_by_user_id = ? WHERE id = ? AND claimed_by_user_id IS NULL
        `).run(userId, vendor.id);

        if (claimRes.changes === 0) {
          throw new Error('CONFLICT:Store was just claimed');
        }

        const token = createSession(userId);
        return {
          token,
          user: {
            id: userId,
            email,
            name,
            role: 'vendor' as const,
            vendorId: vendor.id,
            vendorName: vendor.name,
          },
        };
      })();

      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to claim store';
      if (msg.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: msg.slice(10) });
        return;
      }
      if (msg.startsWith('CONFLICT:')) {
        res.status(409).json({ error: msg.slice(9) });
        return;
      }
      res.status(500).json({ error: 'Unable to claim vendor store' });
    }
  });

  // Protected Vendor Routes
  app.get('/api/vendor/analytics', requireVendor, (req: AuthedRequest, res) => {
    const vendorId = req.user!.vendorId!;

    const summary = db.prepare(`
      SELECT
        COALESCE(SUM(oi.line_total), 0) as total_revenue,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COUNT(DISTINCT oi.order_id) as order_count
      FROM order_items oi
      WHERE oi.vendor_id = ?
    `).get(vendorId) as { total_revenue: number; units_sold: number; order_count: number };

    const stockStats = db.prepare(`
      SELECT
        COUNT(*) as active_skus,
        COALESCE(SUM(stock), 0) as total_units_in_stock,
        SUM(CASE WHEN stock <= low_stock_threshold THEN 1 ELSE 0 END) as low_stock_count
      FROM products
      WHERE vendor_id = ? AND is_active = 1
    `).get(vendorId) as { active_skus: number; total_units_in_stock: number; low_stock_count: number };

    const dailyRevenue = db.prepare(`
      SELECT
        date(o.created_at) as day,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COALESCE(SUM(oi.quantity), 0) as units
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.vendor_id = ?
      GROUP BY date(o.created_at)
      ORDER BY day ASC
      LIMIT 14
    `).all(vendorId);

    const categoryBreakdown = db.prepare(`
      SELECT
        oi.category,
        COALESCE(SUM(oi.line_total), 0) as revenue,
        COALESCE(SUM(oi.quantity), 0) as units
      FROM order_items oi
      WHERE oi.vendor_id = ?
      GROUP BY oi.category
      ORDER BY revenue DESC
    `).all(vendorId);

    const topProducts = db.prepare(`
      SELECT
        p.id,
        p.sku,
        p.name,
        p.category,
        p.seafood_state,
        p.stock,
        p.low_stock_threshold,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.line_total), 0) as revenue
      FROM products p
      LEFT JOIN order_items oi ON oi.product_id = p.id
      WHERE p.vendor_id = ? AND p.is_active = 1
      GROUP BY p.id
      ORDER BY revenue DESC, p.id ASC
    `).all(vendorId);

    const avgOrderValue = summary.order_count > 0
      ? Math.round(summary.total_revenue / summary.order_count)
      : 0;

    res.json({
      summary: {
        ...summary,
        avg_order_value: avgOrderValue,
        ...stockStats,
      },
      dailyRevenue,
      categoryBreakdown,
      topProducts,
    });
  });

  app.get('/api/vendor/products', requireVendor, (req: AuthedRequest, res) => {
    const rows = db.prepare(`
      SELECT * FROM products
      WHERE vendor_id = ? AND is_active = 1
      ORDER BY id DESC
    `).all(req.user!.vendorId!) as Array<Record<string, unknown>>;

    res.json({
      products: rows.map((r) => ({
        ...r,
        variants: JSON.parse(String(r.variants_json || '[]')),
      })),
    });
  });

  app.post('/api/vendor/products', requireVendor, (req: AuthedRequest, res) => {
    const vendorId = req.user!.vendorId!;
    const b = req.body || {};

    const name = typeof b.name === 'string' ? b.name.trim() : '';
    const category = typeof b.category === 'string' ? b.category.trim() : '';
    const seafoodState = category === 'Wet Seafood' ? 'Wet' : category === 'Dry Seafood' ? 'Dry' : 'N/A';
    const storageType = typeof b.storageType === 'string' ? b.storageType.trim() : 'Chilled Crisper 4-8°C';
    const origin = typeof b.origin === 'string' ? b.origin.trim() : '';
    const unitLabel = typeof b.unitLabel === 'string' ? b.unitLabel.trim() : '500g';
    const price = Number(b.price);
    const stock = Number(b.stock);
    const lowStockThreshold = Number(b.lowStockThreshold || 10);
    const description = typeof b.description === 'string' ? b.description.trim() : '';
    const harvestNote = typeof b.harvestNote === 'string' ? b.harvestNote.trim() : 'Fresh vendor harvest batch';

    if (!name || name.length < 3) {
      res.status(400).json({ error: 'Product name must be at least 3 characters' });
      return;
    }
    if (!['Fruits', 'Vegetables', 'Wet Seafood', 'Dry Seafood'].includes(category)) {
      res.status(400).json({ error: 'Invalid category' });
      return;
    }
    if (!origin) {
      res.status(400).json({ error: 'Origin / harvest location is required' });
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Price must be greater than 0' });
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      res.status(400).json({ error: 'Initial stock must be a non-negative integer' });
      return;
    }

    const artworkByCat: Record<string, string> = {
      Fruits: 'mango',
      Vegetables: 'lettuce',
      'Wet Seafood': 'snapper',
      'Dry Seafood': 'danggit',
    };

    const sku = `${category.slice(0, 3).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const slug = `${slugify(name)}-${crypto.randomBytes(2).toString('hex')}`;
    const variants = [
      { label: unitLabel, multiplier: 1 },
      { label: `Double ${unitLabel}`, multiplier: 1.9 },
    ];

    const created = db.transaction(() => {
      const pRes = db.prepare(`
        INSERT INTO products (
          vendor_id, sku, name, slug, category, seafood_state, storage_type,
          origin, unit_label, variants_json, price, stock, low_stock_threshold,
          artwork_key, description, harvest_note, is_featured
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `).run(
        vendorId,
        sku,
        name,
        slug,
        category,
        seafoodState,
        storageType,
        origin,
        unitLabel,
        JSON.stringify(variants),
        Math.round(price),
        stock,
        lowStockThreshold,
        artworkByCat[category] || 'lettuce',
        description || `${name} sourced directly from ${origin}.`,
        harvestNote
      );

      const pid = Number(pRes.lastInsertRowid);
      db.prepare(`
        INSERT INTO inventory_logs (product_id, vendor_id, change_qty, resulting_stock, reason, reference_id, note)
        VALUES (?, ?, ?, ?, 'restock', ?, ?)
      `).run(pid, vendorId, stock, stock, sku, `Initial listing created by ${req.user!.name}`);

      return db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown>;
    })();

    res.status(201).json({
      product: {
        ...created,
        variants: JSON.parse(String(created.variants_json || '[]')),
      },
    });
  });

  app.patch('/api/vendor/products/:id', requireVendor, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const vendorId = req.user!.vendorId!;
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID' });
      return;
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND vendor_id = ?').get(productId, vendorId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found in your vendor store' });
      return;
    }

    const price = req.body.price !== undefined ? Number(req.body.price) : Number(existing.price);
    const lowStockThreshold = req.body.lowStockThreshold !== undefined ? Number(req.body.lowStockThreshold) : Number(existing.low_stock_threshold);
    const name = typeof req.body.name === 'string' && req.body.name.trim() ? req.body.name.trim() : String(existing.name);
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : String(existing.description);

    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Price must be positive' });
      return;
    }

    db.prepare(`
      UPDATE products
      SET name = ?, price = ?, low_stock_threshold = ?, description = ?, updated_at = datetime('now')
      WHERE id = ? AND vendor_id = ?
    `).run(name, Math.round(price), Math.max(1, Math.round(lowStockThreshold)), description, productId, vendorId);

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown>;
    res.json({
      product: {
        ...updated,
        variants: JSON.parse(String(updated.variants_json || '[]')),
      },
    });
  });

  app.post('/api/vendor/products/:id/stock', requireVendor, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const vendorId = req.user!.vendorId!;
    const delta = Number(req.body.delta);
    const note = typeof req.body.note === 'string' && req.body.note.trim() ? req.body.note.trim() : 'Vendor stock adjustment';

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID' });
      return;
    }
    if (!Number.isInteger(delta) || delta === 0) {
      res.status(400).json({ error: 'Stock adjustment must be a non-zero integer' });
      return;
    }

    try {
      const updated = db.transaction(() => {
        const prod = db.prepare('SELECT id, stock, sku FROM products WHERE id = ? AND vendor_id = ?').get(productId, vendorId) as {
          id: number;
          stock: number;
          sku: string;
        } | undefined;

        if (!prod) {
          throw new Error('NOT_FOUND:Product not found in your vendor store');
        }
        const nextStock = prod.stock + delta;
        if (nextStock < 0) {
          throw new Error(`VALIDATION:Cannot reduce stock below 0 (current stock: ${prod.stock})`);
        }

        db.prepare(`UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStock, productId);
        const reason = delta > 0 ? 'restock' : 'manual_adjustment';
        db.prepare(`
          INSERT INTO inventory_logs (product_id, vendor_id, change_qty, resulting_stock, reason, reference_id, note)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(productId, vendorId, delta, nextStock, reason, prod.sku, note);

        return db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown>;
      })();

      res.json({
        product: {
          ...updated,
          variants: JSON.parse(String(updated.variants_json || '[]')),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stock adjustment failed';
      if (msg.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: msg.slice(10) });
        return;
      }
      if (msg.startsWith('VALIDATION:')) {
        res.status(400).json({ error: msg.slice(11) });
        return;
      }
      res.status(500).json({ error: 'Unable to update stock' });
    }
  });

  app.delete('/api/vendor/products/:id', requireVendor, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const vendorId = req.user!.vendorId!;

    const prod = db.prepare('SELECT id FROM products WHERE id = ? AND vendor_id = ?').get(productId, vendorId);
    if (!prod) {
      res.status(404).json({ error: 'Product not found in your store' });
      return;
    }

    db.prepare(`UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ? AND vendor_id = ?`).run(productId, vendorId);
    res.json({ ok: true });
  });

  app.get('/api/vendor/inventory-logs', requireVendor, (req: AuthedRequest, res) => {
    const logs = db.prepare(`
      SELECT l.*, p.name as product_name, p.sku
      FROM inventory_logs l
      JOIN products p ON p.id = l.product_id
      WHERE l.vendor_id = ?
      ORDER BY l.id DESC
      LIMIT 60
    `).all(req.user!.vendorId!);

    res.json({ logs });
  });

  app.get('/api/vendor/orders', requireVendor, (req: AuthedRequest, res) => {
    const vendorId = req.user!.vendorId!;
    const rows = db.prepare(`
      SELECT
        oi.*,
        o.order_number,
        o.customer_name,
        o.city,
        o.delivery_window,
        o.payment_method,
        o.payment_status,
        o.created_at as order_date
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.vendor_id = ?
      ORDER BY o.id DESC, oi.id ASC
    `).all(vendorId);

    res.json({ items: rows });
  });

  app.patch('/api/vendor/orders/:orderId/items/:itemId/status', requireVendor, (req: AuthedRequest, res) => {
    const orderId = Number(req.params.orderId);
    const itemId = Number(req.params.itemId);
    const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';

    if (!['Confirmed', 'Packing', 'Dispatched', 'Delivered'].includes(status)) {
      res.status(400).json({ error: 'Invalid fulfillment status' });
      return;
    }

    const updated = db.transaction(() => {
      const resUpdate = db.prepare(`
        UPDATE order_items
        SET fulfillment_status = ?
        WHERE id = ? AND order_id = ? AND vendor_id = ?
      `).run(status, itemId, orderId, req.user!.vendorId!);

      if (resUpdate.changes === 0) return null;

      // Sync parent order status based on minimum progress of its items
      const statuses = db.prepare('SELECT fulfillment_status FROM order_items WHERE order_id = ?').all(orderId) as Array<{ fulfillment_status: string }>;
      const rank: Record<string, number> = { Confirmed: 0, Packing: 1, Dispatched: 2, Delivered: 3 };
      const minRank = Math.min(...statuses.map((s) => rank[s.fulfillment_status] ?? 0));
      const parentStatus = Object.keys(rank).find((k) => rank[k] === minRank) || 'Confirmed';
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(parentStatus, orderId);

      return db.prepare('SELECT * FROM order_items WHERE id = ?').get(itemId);
    })();

    if (!updated) {
      res.status(404).json({ error: 'Order line item not found for your vendor account' });
      return;
    }

    res.json({ item: updated });
  });

  app.get('/api/vendor/orders/export.csv', requireVendor, (req: AuthedRequest, res) => {
    const vendorId = req.user!.vendorId!;
    const rows = db.prepare(`
      SELECT
        o.order_number,
        o.created_at,
        o.customer_name,
        o.city,
        oi.sku,
        oi.product_name,
        oi.category,
        oi.seafood_state,
        oi.variant_label,
        oi.quantity,
        oi.unit_price,
        oi.line_total,
        o.payment_method,
        oi.fulfillment_status
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.vendor_id = ?
      ORDER BY o.id DESC
    `).all(vendorId) as Array<Record<string, unknown>>;

    const headers = [
      'Order Number',
      'Date',
      'Customer',
      'City',
      'SKU',
      'Product',
      'Category',
      'Seafood State',
      'Variant',
      'Quantity',
      'Unit Price (PHP)',
      'Line Total (PHP)',
      'Payment Method',
      'Fulfillment Status',
    ];

    const lines = [headers.map(sanitizeCsvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.order_number,
          r.created_at,
          r.customer_name,
          r.city,
          r.sku,
          r.product_name,
          r.category,
          r.seafood_state,
          r.variant_label,
          r.quantity,
          r.unit_price,
          r.line_total,
          r.payment_method,
          r.fulfillment_status,
        ]
          .map(sanitizeCsvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vendor-sales-report.csv"');
    res.send(lines.join('\n'));
  });

  // Vite Dev Middleware or Production Static Serving
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tide & Harvest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
