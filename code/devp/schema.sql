-- MariaDB / InnoDB. A slug is globally unique because the PWA uses it for pairing and sync.
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INT PRIMARY KEY, environment VARCHAR(10) NOT NULL,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS companies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(180) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL, display_name VARCHAR(120) NOT NULL,
  disabled_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS company_members (
  user_id BIGINT UNSIGNED NOT NULL, company_id BIGINT UNSIGNED NOT NULL,
  role ENUM('owner','admin','editor') NOT NULL,
  PRIMARY KEY(user_id,company_id), FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(company_id) REFERENCES companies(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS studio_sessions (
  digest CHAR(64) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, company_id BIGINT UNSIGNED NOT NULL,
  expires BIGINT NOT NULL, INDEX(expires),
  FOREIGN KEY(user_id,company_id) REFERENCES company_members(user_id,company_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS login_attempts (
  bucket CHAR(64) PRIMARY KEY, attempts INT UNSIGNED NOT NULL, expires BIGINT NOT NULL, INDEX(expires)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS studio_captchas (
  id CHAR(48) PRIMARY KEY, scope CHAR(64) NOT NULL, answer_hash CHAR(64) NOT NULL,
  expires BIGINT NOT NULL, INDEX(expires)
) ENGINE=InnoDB;
-- Draft plan catalog. Limits and prices remain unset until agreed.
CREATE TABLE IF NOT EXISTS plans (
  code VARCHAR(32) PRIMARY KEY, title VARCHAR(80) NOT NULL,
  max_shows INT UNSIGNED NULL, max_devices_per_show INT UNSIGNED NULL, media_bytes BIGINT UNSIGNED NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS plan_modules (
  plan_code VARCHAR(32) NOT NULL, module_key VARCHAR(64) NOT NULL,
  PRIMARY KEY(plan_code,module_key), FOREIGN KEY(plan_code) REFERENCES plans(code)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS subscriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, company_id BIGINT UNSIGNED NOT NULL,
  plan_code VARCHAR(32) NOT NULL, state ENUM('trial','active','expired','canceled') NOT NULL,
  starts_at DATETIME NOT NULL, ends_at DATETIME NULL,
  FOREIGN KEY(company_id) REFERENCES companies(id), FOREIGN KEY(plan_code) REFERENCES plans(code),
  INDEX(company_id,state)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS shows (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, slug VARCHAR(64) NOT NULL UNIQUE,
  company_id BIGINT UNSIGNED NOT NULL, body LONGTEXT NOT NULL CHECK(JSON_VALID(body)),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY(company_id) REFERENCES companies(id), INDEX(company_id,id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS uploads (
  filename VARCHAR(48) PRIMARY KEY, company_id BIGINT UNSIGNED NOT NULL, bytes BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(company_id) REFERENCES companies(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS show_codes (
  slug VARCHAR(64) PRIMARY KEY, code CHAR(6) NOT NULL UNIQUE, FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
-- Permanent public routing ID. Independent of show codes, devices and content versions.
CREATE TABLE IF NOT EXISTS show_routes (
  slug VARCHAR(64) PRIMARY KEY, uuid CHAR(36) NOT NULL UNIQUE, FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
-- A provisioned event can override the company plan. Never accept capacity from a catalog edit.
CREATE TABLE IF NOT EXISTS show_display_limits (
  slug VARCHAR(64) PRIMARY KEY, capacity INT UNSIGNED NOT NULL CHECK (capacity > 0),
  FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS devices (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, number INT UNSIGNED NOT NULL, created BIGINT NOT NULL,
  PRIMARY KEY(slug,uuid), UNIQUE(slug,number), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS display_access (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, digest CHAR(64) NOT NULL, state VARCHAR(20) NOT NULL,
  challenge CHAR(6) NOT NULL, requested BIGINT NOT NULL, PRIMARY KEY(slug,uuid), UNIQUE(slug,digest),
  FOREIGN KEY(slug,uuid) REFERENCES devices(slug,uuid)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS display_status (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, seen BIGINT, version BIGINT, content VARCHAR(32),
  leads INT, analytics INT, data_error TINYINT, drained BIGINT, last_lead BIGINT, last_analytics BIGINT,
  PRIMARY KEY(slug,uuid), FOREIGN KEY(slug,uuid) REFERENCES devices(slug,uuid)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS visits (
  id CHAR(36) PRIMARY KEY, slug VARCHAR(64) NOT NULL, body LONGTEXT NOT NULL CHECK(JSON_VALID(body)),
  ts BIGINT NOT NULL, INDEX(slug,ts), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS deliveries (
  visit CHAR(36) PRIMARY KEY, slug VARCHAR(64) NOT NULL, token CHAR(36) UNIQUE, expires BIGINT,
  max_downloads INT, snapshot LONGTEXT, state VARCHAR(24) NOT NULL, staff_state VARCHAR(24) NOT NULL,
  created BIGINT NOT NULL, FOREIGN KEY(slug) REFERENCES shows(slug), FOREIGN KEY(visit) REFERENCES visits(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS download_counts (
  token CHAR(36) NOT NULL, item INT NOT NULL, uses INT NOT NULL, PRIMARY KEY(token,item)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS game_rules (
  slug VARCHAR(64) NOT NULL, version BIGINT NOT NULL, body LONGTEXT NOT NULL,
  PRIMARY KEY(slug,version), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS game_claims (
  slug VARCHAR(64) NOT NULL, id CHAR(36) NOT NULL, code CHAR(12) NOT NULL,
  version BIGINT NOT NULL, station INT NOT NULL, visit CHAR(36) NOT NULL, game VARCHAR(15) NOT NULL,
  score INT NOT NULL, threshold INT NOT NULL, prize VARCHAR(80) NOT NULL,
  submitted BIGINT NOT NULL, collected BIGINT DEFAULT NULL,
  PRIMARY KEY(slug,id), UNIQUE(slug,code), UNIQUE(slug,station,visit,game),
  INDEX(slug,submitted), FOREIGN KEY(slug,version) REFERENCES game_rules(slug,version)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS prize_status (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, pending INT DEFAULT 0, received BIGINT,
  PRIMARY KEY(slug,uuid), FOREIGN KEY(slug,uuid) REFERENCES devices(slug,uuid)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS survey_forms (
  slug VARCHAR(64) NOT NULL, revision VARCHAR(64) NOT NULL, version BIGINT NOT NULL, body LONGTEXT NOT NULL,
  PRIMARY KEY(slug,revision), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS survey_responses (
  slug VARCHAR(64) NOT NULL, id CHAR(36) NOT NULL, revision VARCHAR(64) NOT NULL, station INT NOT NULL,
  submitted BIGINT NOT NULL, answers LONGTEXT NOT NULL, PRIMARY KEY(slug,id),
  INDEX(slug,revision,submitted), FOREIGN KEY(slug,revision) REFERENCES survey_forms(slug,revision)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS survey_status (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, pending INT DEFAULT 0, received BIGINT,
  PRIMARY KEY(slug,uuid), FOREIGN KEY(slug,uuid) REFERENCES devices(slug,uuid)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS badge_keys (
  slug VARCHAR(64) NOT NULL, provider VARCHAR(32) NOT NULL, revision VARCHAR(64) NOT NULL, vault LONGTEXT NOT NULL,
  PRIMARY KEY(slug,provider), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS badge_matches (
  slug VARCHAR(64) NOT NULL, ref VARCHAR(128) NOT NULL, revision VARCHAR(64) NOT NULL, provider VARCHAR(32) NOT NULL,
  scan LONGTEXT, state VARCHAR(32) NOT NULL, updated BIGINT NOT NULL, error TEXT, info LONGTEXT,
  PRIMARY KEY(slug,ref), INDEX(slug,updated), FOREIGN KEY(slug) REFERENCES shows(slug)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS phone_handoffs (
  slug VARCHAR(64) NOT NULL, uuid CHAR(36) NOT NULL, visit CHAR(36) NOT NULL, station INT NOT NULL,
  ticket CHAR(36) NOT NULL UNIQUE, qr CHAR(64) UNIQUE, client CHAR(64) UNIQUE, pin VARCHAR(12),
  tries INT NOT NULL DEFAULT 0, issued BIGINT NOT NULL, expires BIGINT NOT NULL, seen BIGINT NOT NULL,
  state VARCHAR(24) NOT NULL, payload LONGTEXT NOT NULL, PRIMARY KEY(slug,uuid), INDEX(expires),
  FOREIGN KEY(slug,uuid) REFERENCES devices(slug,uuid)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS pairing_attempts (
  client CHAR(64) PRIMARY KEY, minute BIGINT NOT NULL, attempts INT NOT NULL, INDEX(minute)
) ENGINE=InnoDB;

-- Website contact requests belong to the platform, never to an exhibitor or a show.
CREATE TABLE IF NOT EXISTS site_inquiries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL,
  email VARCHAR(254) CHARACTER SET ascii NOT NULL, company VARCHAR(180) NOT NULL,
  topic VARCHAR(50) NOT NULL, message TEXT NOT NULL, created_at BIGINT NOT NULL,
  handled_at BIGINT NULL, INDEX(handled_at,id)
) ENGINE=InnoDB;
