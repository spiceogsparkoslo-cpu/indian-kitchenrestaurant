-- Indian Kitchen Drammen – MySQL schema (MySQL 8+, InnoDB, utf8mb4)
-- Run with: npm run db:init

CREATE TABLE IF NOT EXISTS admins (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  name          VARCHAR(100) NOT NULL DEFAULT 'Admin',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  name_en    VARCHAR(100) NOT NULL DEFAULT '',         -- English name (language switch)
  note       VARCHAR(255) NOT NULL DEFAULT '',
  note_en    VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS menu_items (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id      INT UNSIGNED NOT NULL,
  code             VARCHAR(20)  NOT NULL DEFAULT '',
  name             VARCHAR(150) NOT NULL,
  variant          VARCHAR(60)  NOT NULL DEFAULT '',   -- e.g. Kylling / Lam, Cola / Solo
  allergens        VARCHAR(60)  NOT NULL DEFAULT '',   -- e.g. L/N
  price            INT UNSIGNED NOT NULL,              -- whole NOK
  description      TEXT NULL,
  description_en   TEXT NULL,                          -- English description (language switch)
  image_url        VARCHAR(500) NULL,                  -- optional dish photo (https://… or /images/…)
  requires_options TINYINT(1) NOT NULL DEFAULT 0,      -- customer must pick spice level + allergies
  is_available     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order       INT NOT NULL DEFAULT 0,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_menu_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  INDEX idx_menu_cat (category_id, sort_order)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(120) PRIMARY KEY,              -- '<provider>:<provider user id>', or 'email:<address>' for e-mail accounts
  provider      VARCHAR(20)  NOT NULL,                 -- email / google / facebook / instagram / tiktok
  name          VARCHAR(150) NULL,
  email         VARCHAR(190) NULL,
  phone         VARCHAR(30)  NULL,
  password_hash VARCHAR(100) NULL,                     -- only for e-mail accounts (bcrypt)
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS coupons (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    VARCHAR(120) NOT NULL,
  code       VARCHAR(30)  NOT NULL,
  pct        TINYINT UNSIGNED NOT NULL,
  used       TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupon (user_id, code),
  CONSTRAINT fk_coupon_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id                    VARCHAR(20) PRIMARY KEY,       -- e.g. IK7F3K9QXA
  user_id               VARCHAR(120) NULL,
  customer_name         VARCHAR(100) NOT NULL,
  phone                 VARCHAR(30)  NOT NULL,
  email                 VARCHAR(190) NULL,
  pickup_type           ENUM('pickup','drive_through') NOT NULL,
  car_reg               VARCHAR(12) NULL,              -- drive-through: car registration number
  pickup_date           DATE NOT NULL,
  pickup_time           TIME NOT NULL,
  note                  VARCHAR(500) NULL,
  subtotal              INT UNSIGNED NOT NULL,
  discount              INT UNSIGNED NOT NULL DEFAULT 0,
  total                 INT UNSIGNED NOT NULL,
  coupon_code           VARCHAR(30) NULL,
  payment_method        ENUM('pay_at_pickup','stripe','vipps') NOT NULL,
  payment_status        ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
  status                ENUM('pending_payment','received','preparing','ready','completed','cancelled') NOT NULL DEFAULT 'pending_payment',
  stripe_payment_intent VARCHAR(80) NULL,
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_order_pickup (pickup_date, pickup_time),
  INDEX idx_order_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id     VARCHAR(20) NOT NULL,
  menu_item_id INT UNSIGNED NULL,
  name         VARCHAR(220) NOT NULL,                  -- snapshot at order time
  unit_price   INT UNSIGNED NOT NULL,                  -- snapshot at order time
  quantity     SMALLINT UNSIGNED NOT NULL,
  spice        VARCHAR(30) NULL,
  allergies    VARCHAR(255) NULL,
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_item  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gallery_items (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type       ENUM('image','video') NOT NULL,
  url        VARCHAR(500) NOT NULL,                    -- /uploads/gallery/<file> or https://…
  is_upload  TINYINT(1) NOT NULL DEFAULT 0,            -- 1 = file stored on this server (deleted with the item)
  caption    VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_gallery_sort (is_visible, sort_order)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ref           VARCHAR(12) NOT NULL UNIQUE,           -- shown to the customer, e.g. B7K3QX
  user_id       VARCHAR(120) NULL,
  customer_name VARCHAR(100) NOT NULL,
  phone         VARCHAR(30)  NOT NULL,
  email         VARCHAR(190) NULL,
  booking_date  DATE NOT NULL,
  booking_time  TIME NOT NULL,
  persons       TINYINT UNSIGNED NOT NULL,
  note          VARCHAR(500) NULL,
  status        ENUM('confirmed','completed','no_show','cancelled') NOT NULL DEFAULT 'confirmed',
  source        ENUM('online','admin') NOT NULL DEFAULT 'online',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_booking_date (booking_date, status)
) ENGINE=InnoDB;
