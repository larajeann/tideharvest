-- Tide & Harvest — MySQL 8.0+ / MariaDB 10.6+ Schema
-- Import via: mysql -u root -p < php-local/database/schema.sql

CREATE DATABASE IF NOT EXISTS tide_and_harvest
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE tide_and_harvest;

CREATE TABLE IF NOT EXISTS vendors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  region VARCHAR(120) NOT NULL,
  specialty VARCHAR(255) NOT NULL,
  claimed_by_user_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer', 'vendor') NOT NULL DEFAULT 'customer',
  vendor_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT UNSIGNED NOT NULL,
  sku VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  category ENUM('Fruits', 'Vegetables', 'Wet Seafood', 'Dry Seafood') NOT NULL,
  seafood_state ENUM('N/A', 'Wet', 'Dry') NOT NULL DEFAULT 'N/A',
  storage_type VARCHAR(80) NOT NULL,
  origin VARCHAR(120) NOT NULL,
  unit_label VARCHAR(60) NOT NULL,
  variants_json JSON NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  compare_at_price DECIMAL(10, 2) NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 10,
  image_url VARCHAR(255) NULL,
  description TEXT NOT NULL,
  harvest_note VARCHAR(255) NOT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_products_category (category, is_active),
  INDEX idx_products_vendor (vendor_id),
  CONSTRAINT fk_products_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(30) NOT NULL UNIQUE,
  user_id INT UNSIGNED NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_email VARCHAR(190) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL,
  delivery_address VARCHAR(255) NOT NULL,
  city VARCHAR(80) NOT NULL,
  postal_code VARCHAR(20) NOT NULL,
  delivery_window VARCHAR(100) NOT NULL,
  payment_method ENUM('card', 'gcash', 'maya', 'cod') NOT NULL,
  payment_status ENUM('paid', 'pending_cod') NOT NULL,
  payment_reference VARCHAR(80) NOT NULL,
  promo_code VARCHAR(40) NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  shipping_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('Confirmed', 'Packing', 'Dispatched', 'Delivered') NOT NULL DEFAULT 'Confirmed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_orders_email (customer_email),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  vendor_id INT UNSIGNED NOT NULL,
  product_name VARCHAR(160) NOT NULL,
  sku VARCHAR(40) NOT NULL,
  category VARCHAR(40) NOT NULL,
  seafood_state VARCHAR(10) NOT NULL,
  variant_label VARCHAR(80) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  line_total DECIMAL(10, 2) NOT NULL,
  fulfillment_status ENUM('Confirmed', 'Packing', 'Dispatched', 'Delivered') NOT NULL DEFAULT 'Confirmed',
  INDEX idx_order_items_vendor (vendor_id),
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  vendor_id INT UNSIGNED NOT NULL,
  change_qty INT NOT NULL,
  resulting_stock INT UNSIGNED NOT NULL,
  reason ENUM('initial_seed', 'sale_deduction', 'restock', 'manual_adjustment') NOT NULL,
  reference_id VARCHAR(60) NULL,
  note VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_logs_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO vendors (id, name, slug, region, specialty) VALUES
(1, 'Future Greens Hydroponics', 'future-greens-hydroponics', 'Santa Rosa, Laguna', 'Clean-root hydroponic lettuces, herbs & heirloom greenhouse vegetables'),
(2, 'Guimaras Orchard Collective', 'guimaras-orchard-collective', 'Jordan, Guimaras', 'Tree-ripened carabao mangoes, dragon fruit & highland citrus'),
(3, 'Palawan Deep Catch', 'palawan-deep-catch', 'Coron, Palawan', 'Day-boat wild snapper, tiger prawns & sashimi-grade tuna on crushed ice'),
(4, 'Bantayan Sun-Cured Pantry', 'bantayan-sun-cured-pantry', 'Bantayan Island, Cebu', 'Artisanal low-salt sun-dried danggit, pusit & oak-smoked fillets');
