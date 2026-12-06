import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'tide_and_harvest.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      region TEXT NOT NULL,
      specialty TEXT NOT NULL,
      claimed_by_user_id INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'vendor')),
      vendor_id INTEGER NULL REFERENCES vendors(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('Fruits', 'Vegetables', 'Wet Seafood', 'Dry Seafood')),
      seafood_state TEXT NOT NULL DEFAULT 'N/A' CHECK(seafood_state IN ('N/A', 'Wet', 'Dry')),
      storage_type TEXT NOT NULL,
      origin TEXT NOT NULL,
      unit_label TEXT NOT NULL,
      variants_json TEXT NOT NULL,
      price REAL NOT NULL CHECK(price >= 0),
      compare_at_price REAL NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      low_stock_threshold INTEGER NOT NULL DEFAULT 10,
      image_url TEXT NULL,
      artwork_key TEXT NOT NULL,
      description TEXT NOT NULL,
      harvest_note TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      city TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      delivery_window TEXT NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('card', 'gcash', 'maya', 'cod')),
      payment_status TEXT NOT NULL CHECK(payment_status IN ('paid', 'pending_cod')),
      payment_reference TEXT NOT NULL,
      promo_code TEXT NULL,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      shipping_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed', 'Packing', 'Dispatched', 'Delivered')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      category TEXT NOT NULL,
      seafood_state TEXT NOT NULL,
      variant_label TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      line_total REAL NOT NULL,
      fulfillment_status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(fulfillment_status IN ('Confirmed', 'Packing', 'Dispatched', 'Delivered'))
    );

    CREATE TABLE IF NOT EXISTS inventory_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      change_qty INTEGER NOT NULL,
      resulting_stock INTEGER NOT NULL,
      reason TEXT NOT NULL CHECK(reason IN ('initial_seed', 'sale_deduction', 'restock', 'manual_adjustment')),
      reference_id TEXT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const vendorCount = (db.prepare('SELECT COUNT(*) as count FROM vendors').get() as { count: number }).count;
  if (vendorCount === 0) {
    seedInitialData();
  }
}

function seedInitialData() {
  const seedTx = db.transaction(() => {
    const insertVendor = db.prepare(`
      INSERT INTO vendors (name, slug, region, specialty)
      VALUES (?, ?, ?, ?)
    `);

    const vGreens = Number(insertVendor.run(
      'Future Greens Hydroponics',
      'future-greens-hydroponics',
      'Santa Rosa, Laguna',
      'Clean-root hydroponic lettuces, herbs & heirloom greenhouse vegetables'
    ).lastInsertRowid);

    const vOrchard = Number(insertVendor.run(
      'Guimaras Orchard Collective',
      'guimaras-orchard-collective',
      'Jordan, Guimaras',
      'Tree-ripened carabao mangoes, dragon fruit & highland citrus'
    ).lastInsertRowid);

    const vWetSea = Number(insertVendor.run(
      'Palawan Deep Catch',
      'palawan-deep-catch',
      'Coron, Palawan',
      'Day-boat wild snapper, tiger prawns & sashimi-grade tuna on crushed ice'
    ).lastInsertRowid);

    const vDrySea = Number(insertVendor.run(
      'Bantayan Sun-Cured Pantry',
      'bantayan-sun-cured-pantry',
      'Bantayan Island, Cebu',
      'Artisanal low-salt sun-dried danggit, pusit & oak-smoked fillets'
    ).lastInsertRowid);

    const insertProduct = db.prepare(`
      INSERT INTO products (
        vendor_id, sku, name, slug, category, seafood_state, storage_type,
        origin, unit_label, variants_json, price, compare_at_price,
        stock, low_stock_threshold, image_url, artwork_key, description, harvest_note, is_featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertLog = db.prepare(`
      INSERT INTO inventory_logs (product_id, vendor_id, change_qty, resulting_stock, reason, reference_id, note)
      VALUES (?, ?, ?, ?, 'initial_seed', 'SEED-001', ?)
    `);

    const insertReview = db.prepare(`
      INSERT INTO reviews (product_id, author_name, rating, comment, verified_purchase)
      VALUES (?, ?, ?, ?, 1)
    `);

    const products = [
      {
        vendorId: vOrchard,
        sku: 'FRT-MNG-01',
        name: 'Guimaras Sweet Carabao Mangoes',
        slug: 'guimaras-sweet-carabao-mangoes',
        category: 'Fruits',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Jordan, Guimaras',
        unitLabel: '1kg (3-4 pcs)',
        variants: [
          { label: '1kg Basket', multiplier: 1 },
          { label: '2.5kg Family Box', multiplier: 2.35 },
          { label: '5kg Harvest Crate', multiplier: 4.5 },
        ],
        price: 320,
        compareAtPrice: 380,
        stock: 48,
        lowStock: 12,
        imageUrl: '/src/assets/images/prod_tropical_fruits_1796048620597.jpg',
        artworkKey: 'mango',
        description: 'Export-grade, tree-ripened Philippine Carabao mangoes harvested at peak Brix sweetness with zero carbide ripening.',
        harvestNote: 'Picked 36 hours prior to dispatch · Hand-sorted by sugar grade',
        featured: 1,
        reviews: [
          { author: 'Clarisse Mendoza', rating: 5, comment: 'Arrived fragrant and naturally sweet. Zero bruising in the molded tray.' },
          { author: 'Paolo Reyes', rating: 5, comment: 'Best Guimaras batch this season—ordered the 2.5kg box for family brunch.' },
        ],
      },
      {
        vendorId: vOrchard,
        sku: 'FRT-DRG-02',
        name: 'Ruby Red Dragon Fruit',
        slug: 'ruby-red-dragon-fruit',
        category: 'Fruits',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Lipa, Batangas',
        unitLabel: '1kg (2-3 pcs)',
        variants: [
          { label: '1kg Pack', multiplier: 1 },
          { label: '2kg Pack', multiplier: 1.9 },
        ],
        price: 240,
        compareAtPrice: null,
        stock: 34,
        lowStock: 10,
        imageUrl: null,
        artworkKey: 'dragonfruit',
        description: 'Vibrant magenta-flesh pitaya rich in antioxidants, crisp seed texture, and delicate berry-like sweetness.',
        harvestNote: 'Morning orchard cut · Naturally pollinated without synthetic sprays',
        featured: 0,
        reviews: [
          { author: 'Teresa Lim', rating: 5, comment: 'Deep ruby flesh and super juicy. Great chilled for breakfast bowls.' },
        ],
      },
      {
        vendorId: vOrchard,
        sku: 'FRT-CIT-03',
        name: 'Davao Pomelo & Calamansi Duo',
        slug: 'davao-pomelo-calamansi-duo',
        category: 'Fruits',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Calinan, Davao',
        unitLabel: '1.5kg Bundle',
        variants: [
          { label: '1.5kg Duo', multiplier: 1 },
          { label: '3kg Estate Pack', multiplier: 1.85 },
        ],
        price: 290,
        compareAtPrice: 330,
        stock: 27,
        lowStock: 8,
        imageUrl: null,
        artworkKey: 'citrus',
        description: 'Rosy-pink Magallanes pomelo segments paired with thin-skinned, aromatic green calamansi ideal for seafood marinades.',
        harvestNote: 'Air-freighted daily from Davao highlands',
        featured: 0,
        reviews: [
          { author: 'Marco Santos', rating: 5, comment: 'The pomelo segments peel cleanly with zero bitterness, and the calamansi is bursting with juice.' },
        ],
      },
      {
        vendorId: vGreens,
        sku: 'VEG-BTR-01',
        name: 'Living Hydroponic Butterhead Lettuce',
        slug: 'living-hydroponic-butterhead-lettuce',
        category: 'Vegetables',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Santa Rosa Greenhouse, Laguna',
        unitLabel: '2 Living Heads',
        variants: [
          { label: '2 Heads (Living Roots)', multiplier: 1 },
          { label: '4 Heads Family Pack', multiplier: 1.85 },
        ],
        price: 185,
        compareAtPrice: null,
        stock: 64,
        lowStock: 15,
        imageUrl: '/src/assets/images/prod_hydroponic_greens_1796048620745.jpg',
        artworkKey: 'lettuce',
        description: 'Pesticide-free Salanova and Butterhead rosettes delivered with living roots intact for up to 10 days of crispness.',
        harvestNote: 'Controlled indoor NFT hydroponics · 90% less water than field crops',
        featured: 1,
        reviews: [
          { author: 'Bianca Tan', rating: 5, comment: 'Still crisp in the crisper a full week later because the root pod keeps it hydrated!' },
          { author: 'Miguel Navarro', rating: 5, comment: 'Clean leaves—barely needs rinsing before tossing into salad.' },
        ],
      },
      {
        vendorId: vGreens,
        sku: 'VEG-HRL-02',
        name: 'Heirloom Cherry Tomatoes & Japanese Cucumbers',
        slug: 'heirloom-cherry-tomatoes-japanese-cucumbers',
        category: 'Vegetables',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Tagaytay Ridge Greenhouse',
        unitLabel: '500g Medley',
        variants: [
          { label: '500g Medley', multiplier: 1 },
          { label: '1kg Kitchen Box', multiplier: 1.9 },
        ],
        price: 265,
        compareAtPrice: 300,
        stock: 41,
        lowStock: 10,
        imageUrl: '/src/assets/images/prod_heirloom_vegetables_1796048621019.jpg',
        artworkKey: 'tomatoes',
        description: 'Vine-ripened red, amber, and striped heirloom cherry tomatoes paired with thin-skinned burpless Japanese cucumbers.',
        harvestNote: 'Vine-harvested at dawn · Packed in breathable kraft punnets',
        featured: 1,
        reviews: [
          { author: 'Hannah Cruz', rating: 5, comment: 'The yellow cherry tomatoes taste like candy. Super crunchy cucumbers too.' },
        ],
      },
      {
        vendorId: vGreens,
        sku: 'VEG-KAL-03',
        name: 'Hydroponic Baby Kale & Sweet Basil',
        slug: 'hydroponic-baby-kale-sweet-basil',
        category: 'Vegetables',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Santa Rosa Greenhouse, Laguna',
        unitLabel: '250g Pack',
        variants: [
          { label: '250g Duo', multiplier: 1 },
          { label: '500g Chef Pack', multiplier: 1.85 },
        ],
        price: 195,
        compareAtPrice: null,
        stock: 38,
        lowStock: 10,
        imageUrl: null,
        artworkKey: 'kale',
        description: 'Tender baby Tuscan kale leaves free of tough stems, bundled with aromatic Genovese sweet basil.',
        harvestNote: 'Zero soil grit · Triple-filtered nutrient mist cultivation',
        featured: 0,
        reviews: [
          { author: 'Chef Ramon Dy', rating: 5, comment: 'Consistent leaf size and intense basil aroma for pesto and salads.' },
        ],
      },
      {
        vendorId: vGreens,
        sku: 'VEG-SLD-04',
        name: 'Crisp Highland Mesclun & Arugula Mix',
        slug: 'crisp-highland-mesclun-arugula-mix',
        category: 'Vegetables',
        seafoodState: 'N/A',
        storageType: 'Chilled Crisper 4-8°C',
        origin: 'Atok, Benguet',
        unitLabel: '350g Clamshell',
        variants: [
          { label: '350g Box', multiplier: 1 },
          { label: '700g Party Box', multiplier: 1.9 },
        ],
        price: 220,
        compareAtPrice: null,
        stock: 9,
        lowStock: 10,
        imageUrl: null,
        artworkKey: 'saladmix',
        description: 'Peppery wild arugula, lollo rosso, and crisp oakleaf greens triple-washed in chilled spring water.',
        harvestNote: 'Pre-cooled to 4°C before leaving the Benguet packing house',
        featured: 0,
        reviews: [
          { author: 'Elena Gomez', rating: 4, comment: 'Peppery arugula bite is fantastic with lemon olive oil.' },
        ],
      },
      {
        vendorId: vWetSea,
        sku: 'SEA-WET-01',
        name: 'Wild-Caught Red Snapper (Maya-Maya)',
        slug: 'wild-caught-red-snapper',
        category: 'Wet Seafood',
        seafoodState: 'Wet',
        storageType: 'Cold-Chain 0-4°C',
        origin: 'Coron, Palawan',
        unitLabel: '1kg Whole Scaled',
        variants: [
          { label: '1kg Whole (Scaled & Gutted)', multiplier: 1 },
          { label: '1kg Fillet Cuts', multiplier: 1.15 },
          { label: '2kg Family Catch', multiplier: 1.92 },
        ],
        price: 680,
        compareAtPrice: 750,
        stock: 22,
        lowStock: 8,
        imageUrl: '/src/assets/images/prod_wet_seafood_1796048621765.jpg',
        artworkKey: 'snapper',
        description: 'Line-caught Palawan red snapper with crystal-clear eyes and sweet, flaky white flesh. Delivered on food-grade gel ice.',
        harvestNote: 'Day-boat landing · Vacuum-chilled within 3 hours of catch',
        featured: 1,
        reviews: [
          { author: 'Victor Villanueva', rating: 5, comment: 'Zero fishy odor, firm flesh, and scaled cleanly so it went straight into the steamer.' },
          { author: 'Grace Uy', rating: 5, comment: 'Gel ice packs were still solid upon arrival in Makati.' },
        ],
      },
      {
        vendorId: vWetSea,
        sku: 'SEA-WET-02',
        name: 'Jumbo Black Tiger Prawns (Sugpo)',
        slug: 'jumbo-black-tiger-prawns',
        category: 'Wet Seafood',
        seafoodState: 'Wet',
        storageType: 'Cold-Chain 0-4°C',
        origin: 'Capiz Coastal Farms',
        unitLabel: '500g (8-10 pcs)',
        variants: [
          { label: '500g Chilled', multiplier: 1 },
          { label: '1kg Chilled', multiplier: 1.92 },
        ],
        price: 890,
        compareAtPrice: null,
        stock: 19,
        lowStock: 8,
        imageUrl: null,
        artworkKey: 'prawns',
        description: 'Plump, sweet-snapping black tiger prawns packed with rich head-on tomalley, ideal for grilling or garlic butter.',
        harvestNote: 'Brackish-water harvest · Never soaked in polyphosphates',
        featured: 1,
        reviews: [
          { author: 'Jansen Chua', rating: 5, comment: 'Huge size and super sweet meat. Heads stayed intact during transit.' },
        ],
      },
      {
        vendorId: vWetSea,
        sku: 'SEA-WET-03',
        name: 'Live-Chilled Blue Swimmer Crabs (Alimasag)',
        slug: 'blue-swimmer-crabs-alimasag',
        category: 'Wet Seafood',
        seafoodState: 'Wet',
        storageType: 'Cold-Chain 0-4°C',
        origin: 'Sorsogon Bay',
        unitLabel: '1kg (4-5 pcs)',
        variants: [
          { label: '1kg Whole Crabs', multiplier: 1 },
          { label: '2kg Feast Pack', multiplier: 1.9 },
        ],
        price: 740,
        compareAtPrice: null,
        stock: 14,
        lowStock: 6,
        imageUrl: null,
        artworkKey: 'crab',
        description: 'Heavy-shell female and male blue crabs selected for dense lump meat and sweet coastal flavor.',
        harvestNote: 'Morning bay trap catch · Packed in insulated ice-slurry liners',
        featured: 0,
        reviews: [
          { author: 'Marisol Aquino', rating: 5, comment: 'Heavy crabs filled with meat—made the best ginataang alimasag.' },
        ],
      },
      {
        vendorId: vWetSea,
        sku: 'SEA-WET-04',
        name: 'Sashimi-Grade Yellowfin Tuna Belly',
        slug: 'sashimi-grade-yellowfin-tuna-belly',
        category: 'Wet Seafood',
        seafoodState: 'Wet',
        storageType: 'Cold-Chain 0-4°C',
        origin: 'General Santos',
        unitLabel: '500g Block',
        variants: [
          { label: '500g Sashimi Block', multiplier: 1 },
          { label: '1kg Chef Slab', multiplier: 1.92 },
        ],
        price: 820,
        compareAtPrice: 910,
        stock: 7,
        lowStock: 8,
        imageUrl: null,
        artworkKey: 'tuna',
        description: 'Rich, marbled handline-caught yellowfin tuna belly trimmed and vacuum-sealed at sea for sashimi or searing.',
        harvestNote: 'Sashimi-grade ultra-low chill · Mercury-tested lot',
        featured: 0,
        reviews: [
          { author: 'Kenji Takahashi', rating: 5, comment: 'Clean marbling and melts on the palate. Great value for GenSan belly.' },
        ],
      },
      {
        vendorId: vDrySea,
        sku: 'SEA-DRY-01',
        name: 'Bantayan Sun-Dried Boneless Danggit',
        slug: 'bantayan-sun-dried-boneless-danggit',
        category: 'Dry Seafood',
        seafoodState: 'Dry',
        storageType: 'Ambient Sun-Cured',
        origin: 'Bantayan Island, Cebu',
        unitLabel: '250g Vacuum Pack',
        variants: [
          { label: '250g Pouch', multiplier: 1 },
          { label: '500g Pantry Pack', multiplier: 1.9 },
          { label: '1kg Gift Tin', multiplier: 3.7 },
        ],
        price: 420,
        compareAtPrice: 460,
        stock: 56,
        lowStock: 12,
        imageUrl: '/src/assets/images/prod_dry_seafood_1796048622021.jpg',
        artworkKey: 'danggit',
        description: 'Crisp, lightly salted butterflied rabbitfish cured under clean coastal sun on elevated bamboo racks. Fries to golden lace.',
        harvestNote: 'Low-sodium sea salt cure · Odor-locked double vacuum pouch',
        featured: 1,
        reviews: [
          { author: 'Nadine Bautista', rating: 5, comment: 'Not overly salty like market danggit, and the vacuum bag keeps the kitchen odor-free until frying.' },
          { author: 'Arthur Ong', rating: 5, comment: 'Crisps up in 45 seconds! Perfect with spiced vinegar and garlic rice.' },
        ],
      },
      {
        vendorId: vDrySea,
        sku: 'SEA-DRY-02',
        name: 'Golden Sun-Dried Squid (Pusit)',
        slug: 'golden-sun-dried-squid',
        category: 'Dry Seafood',
        seafoodState: 'Dry',
        storageType: 'Ambient Sun-Cured',
        origin: 'Bantayan Island, Cebu',
        unitLabel: '250g Vacuum Pack',
        variants: [
          { label: '250g Whole Cleaned', multiplier: 1 },
          { label: '500g Pantry Pack', multiplier: 1.9 },
        ],
        price: 460,
        compareAtPrice: null,
        stock: 39,
        lowStock: 10,
        imageUrl: null,
        artworkKey: 'driedsquid',
        description: 'Translucent, naturally sweet sun-dried baby squid split and cleaned with zero artificial bleaching agents.',
        harvestNote: '100% solar rack cured · 9-month pantry shelf stability',
        featured: 0,
        reviews: [
          { author: 'Liza Mercado', rating: 5, comment: 'Tender after a quick pan sear, not leathery at all.' },
        ],
      },
      {
        vendorId: vDrySea,
        sku: 'SEA-DRY-03',
        name: 'Artisanal Oak-Smoked Tinapa Fillets',
        slug: 'artisanal-oak-smoked-tinapa-fillets',
        category: 'Dry Seafood',
        seafoodState: 'Dry',
        storageType: 'Ambient Sun-Cured',
        origin: 'Rosario, Cavite',
        unitLabel: '300g Pack (6 fillets)',
        variants: [
          { label: '300g Boneless Fillets', multiplier: 1 },
          { label: '600g Brunch Pack', multiplier: 1.88 },
        ],
        price: 340,
        compareAtPrice: null,
        stock: 31,
        lowStock: 10,
        imageUrl: null,
        artworkKey: 'smokedfish',
        description: 'Deboned Pacific mackerel fillets slow-smoked over aged mango wood & oak chips for a rich golden finish.',
        harvestNote: 'Small-batch smoke house · Ready to pan-crisp or flake into pasta',
        featured: 0,
        reviews: [
          { author: 'Darius Roxas', rating: 5, comment: 'Smoky aroma without being bitter, and boneless fillets are a huge time saver.' },
        ],
      },
    ];

    const productIdMap = new Map<string, { id: number; vendorId: number; price: number; name: string; sku: string; category: string; seafoodState: string }>();

    for (const p of products) {
      const pid = Number(insertProduct.run(
        p.vendorId,
        p.sku,
        p.name,
        p.slug,
        p.category,
        p.seafoodState,
        p.storageType,
        p.origin,
        p.unitLabel,
        JSON.stringify(p.variants),
        p.price,
        p.compareAtPrice,
        p.stock,
        p.lowStock,
        p.imageUrl,
        p.artworkKey,
        p.description,
        p.harvestNote,
        p.featured
      ).lastInsertRowid);

      productIdMap.set(p.sku, {
        id: pid,
        vendorId: p.vendorId,
        price: p.price,
        name: p.name,
        sku: p.sku,
        category: p.category,
        seafoodState: p.seafoodState,
      });

      insertLog.run(pid, p.vendorId, p.stock, p.stock, `Opening harvest stock for ${p.name}`);

      for (const r of p.reviews) {
        insertReview.run(pid, r.author, r.rating, r.comment);
      }
    }

    // Seed 6 realistic multi-day orders so vendor sales charts & fulfillment tables are populated out of the box
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_email, customer_phone,
        delivery_address, city, postal_code, delivery_window,
        payment_method, payment_status, payment_reference, promo_code,
        subtotal, discount_amount, shipping_fee, total_amount, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, vendor_id, product_name, sku, category, seafood_state,
        variant_label, unit_price, quantity, line_total, fulfillment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const historicalOrders = [
      {
        num: 'TH-1001',
        name: 'Sofia Alcaraz',
        email: 'sofia.alcaraz@example.com',
        phone: '+63 917 555 0101',
        addr: '42 Salcedo St, Legazpi Village',
        city: 'Makati',
        zip: '1229',
        win: 'Tomorrow 7AM–11AM Morning Catch',
        pay: 'gcash',
        payStatus: 'paid',
        ref: 'GC-982341',
        status: 'Delivered',
        offset: '-5 days',
        items: [
          { sku: 'VEG-BTR-01', qty: 3, variant: '2 Heads (Living Roots)', mult: 1 },
          { sku: 'SEA-WET-01', qty: 1, variant: '1kg Whole (Scaled & Gutted)', mult: 1 },
          { sku: 'FRT-MNG-01', qty: 2, variant: '1kg Basket', mult: 1 },
        ],
      },
      {
        num: 'TH-1002',
        name: 'Rafael Domingo',
        email: 'rafael.d@example.com',
        phone: '+63 918 555 0144',
        addr: '18 Katipunan Ave, Loyola Heights',
        city: 'Quezon City',
        zip: '1108',
        win: 'Today 2PM–6PM Cold-Chain',
        pay: 'card',
        payStatus: 'paid',
        ref: 'CARD-441209',
        status: 'Delivered',
        offset: '-4 days',
        items: [
          { sku: 'SEA-DRY-01', qty: 2, variant: '250g Pouch', mult: 1 },
          { sku: 'SEA-WET-02', qty: 2, variant: '500g Chilled', mult: 1 },
          { sku: 'VEG-HRL-02', qty: 2, variant: '500g Medley', mult: 1 },
        ],
      },
      {
        num: 'TH-1003',
        name: 'Camille Sy',
        email: 'camille.sy@example.com',
        phone: '+63 917 555 0198',
        addr: '88 High Street South, BGC',
        city: 'Taguig',
        zip: '1634',
        win: 'Express 2-Hour Metro',
        pay: 'maya',
        payStatus: 'paid',
        ref: 'MY-773120',
        status: 'Delivered',
        offset: '-3 days',
        items: [
          { sku: 'SEA-WET-04', qty: 2, variant: '500g Sashimi Block', mult: 1 },
          { sku: 'VEG-KAL-03', qty: 2, variant: '250g Duo', mult: 1 },
          { sku: 'FRT-DRG-02', qty: 2, variant: '1kg Pack', mult: 1 },
        ],
      },
      {
        num: 'TH-1004',
        name: 'Anton Bautista',
        email: 'anton.b@example.com',
        phone: '+63 920 555 0162',
        addr: '105 Acacia Ave, Ayala Alabang',
        city: 'Muntinlupa',
        zip: '1780',
        win: 'Tomorrow 7AM–11AM Morning Catch',
        pay: 'card',
        payStatus: 'paid',
        ref: 'CARD-883920',
        status: 'Dispatched',
        offset: '-2 days',
        items: [
          { sku: 'SEA-WET-03', qty: 2, variant: '1kg Whole Crabs', mult: 1 },
          { sku: 'SEA-DRY-02', qty: 2, variant: '250g Whole Cleaned', mult: 1 },
          { sku: 'FRT-CIT-03', qty: 1, variant: '1.5kg Duo', mult: 1 },
        ],
      },
      {
        num: 'TH-1005',
        name: 'Beatrice Lim',
        email: 'beatrice.lim@example.com',
        phone: '+63 917 555 0175',
        addr: '24 Wilson St, Greenhills',
        city: 'San Juan',
        zip: '1502',
        win: 'Today 2PM–6PM Cold-Chain',
        pay: 'gcash',
        payStatus: 'paid',
        ref: 'GC-559102',
        status: 'Packing',
        offset: '-1 days',
        items: [
          { sku: 'VEG-BTR-01', qty: 4, variant: '2 Heads (Living Roots)', mult: 1 },
          { sku: 'VEG-SLD-04', qty: 2, variant: '350g Box', mult: 1 },
          { sku: 'SEA-DRY-03', qty: 3, variant: '300g Boneless Fillets', mult: 1 },
        ],
      },
      {
        num: 'TH-1006',
        name: 'Diego Navarro',
        email: 'diego.n@example.com',
        phone: '+63 919 555 0133',
        addr: '12 Shaw Blvd, Kapitolyo',
        city: 'Pasig',
        zip: '1603',
        win: 'Today 2PM–6PM Cold-Chain',
        pay: 'cod',
        payStatus: 'pending_cod',
        ref: 'COD-1006',
        status: 'Confirmed',
        offset: '0 days',
        items: [
          { sku: 'FRT-MNG-01', qty: 3, variant: '1kg Basket', mult: 1 },
          { sku: 'SEA-WET-01', qty: 1, variant: '1kg Whole (Scaled & Gutted)', mult: 1 },
          { sku: 'SEA-DRY-01', qty: 2, variant: '250g Pouch', mult: 1 },
        ],
      },
    ];

    for (const o of historicalOrders) {
      let subtotal = 0;
      const preparedItems: Array<{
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
      }> = [];

      for (const it of o.items) {
        const prod = productIdMap.get(it.sku);
        if (!prod) continue;
        const unitPrice = Math.round(prod.price * it.mult);
        const lineTotal = unitPrice * it.qty;
        subtotal += lineTotal;
        preparedItems.push({
          productId: prod.id,
          vendorId: prod.vendorId,
          productName: prod.name,
          sku: prod.sku,
          category: prod.category,
          seafoodState: prod.seafoodState,
          variantLabel: it.variant,
          unitPrice,
          quantity: it.qty,
          lineTotal,
        });
      }

      const shippingFee = subtotal >= 1500 ? 0 : 120;
      const total = subtotal + shippingFee;
      const oid = Number(insertOrder.run(
        o.num,
        o.name,
        o.email,
        o.phone,
        o.addr,
        o.city,
        o.zip,
        o.win,
        o.pay,
        o.payStatus,
        o.ref,
        null,
        subtotal,
        0,
        shippingFee,
        total,
        o.status,
        o.offset
      ).lastInsertRowid);

      for (const item of preparedItems) {
        insertOrderItem.run(
          oid,
          item.productId,
          item.vendorId,
          item.productName,
          item.sku,
          item.category,
          item.seafoodState,
          item.variantLabel,
          item.unitPrice,
          item.quantity,
          item.lineTotal,
          o.status
        );
      }
    }
  });

  seedTx();
}
