-- MTC OS // mtcwork.ai.studio — On-Demand Job Sync & User Settlement Schema (PostgreSQL + PostGIS)
-- Strict On-Demand Access Rule:
-- Offers are retrieved ONLY via tile_id (job_source_tiles) OR spatial proximity (ST_DWithin).

CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Tile / Source Registry (Tiles clicked by user or matched spatially)
CREATE TABLE IF NOT EXISTS job_source_tiles (
  tile_id            VARCHAR(64) PRIMARY KEY,
  name               VARCHAR(160) NOT NULL,
  source_type        VARCHAR(32) NOT NULL CHECK (source_type IN ('foreign_agencies_sync', 'pup_cbop_sync')),
  country            CHAR(2) NOT NULL,
  region_label       VARCHAR(120) NOT NULL,
  center_lat         DOUBLE PRECISION NOT NULL,
  center_lon         DOUBLE PRECISION NOT NULL,
  center_geo         GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                       ST_SetSRID(ST_MakePoint(center_lon, center_lat), 4326)::geography
                     ) STORED,
  coverage_radius_km INTEGER NOT NULL CHECK (coverage_radius_km > 0 AND coverage_radius_km <= 1000),
  endpoint_url       TEXT NOT NULL,
  connector_mode     VARCHAR(32) NOT NULL DEFAULT 'live_with_fallback',
  ttl_seconds        INTEGER NOT NULL DEFAULT 900 CHECK (ttl_seconds >= 60),
  last_synced_at     TIMESTAMPTZ NULL,
  cached_count       INTEGER NOT NULL DEFAULT 0,
  active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_source_tiles_geo
  ON job_source_tiles USING GIST (center_geo);

-- 2. Normalized Job Offers (CBOP / PUP + Assigned Foreign Agencies)
CREATE TABLE IF NOT EXISTS job_offers (
  id                 UUID PRIMARY KEY,
  external_id        VARCHAR(128) NOT NULL,
  tile_id            VARCHAR(64) NOT NULL REFERENCES job_source_tiles(tile_id) ON DELETE CASCADE,
  source_type        VARCHAR(32) NOT NULL CHECK (source_type IN ('foreign_agencies_sync', 'pup_cbop_sync')),
  source_name        VARCHAR(160) NOT NULL,
  title              VARCHAR(240) NOT NULL,
  description        TEXT NOT NULL,
  employer_or_agency VARCHAR(180) NOT NULL,
  country            CHAR(2) NOT NULL,
  city               VARCHAR(120) NOT NULL,
  powiat             VARCHAR(120) NULL,
  lat                DOUBLE PRECISION NOT NULL,
  lon                DOUBLE PRECISION NOT NULL,
  location           GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                       ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
                     ) STORED,
  geocoded_auto      BOOLEAN NOT NULL DEFAULT FALSE,
  salary_min         NUMERIC(12, 2) NULL,
  salary_max         NUMERIC(12, 2) NULL,
  currency           VARCHAR(8) NOT NULL DEFAULT 'PLN',
  salary_period      VARCHAR(16) NOT NULL DEFAULT 'monthly' CHECK (salary_period IN ('hourly', 'monthly', 'project')),
  contract_type      VARCHAR(64) NOT NULL,
  status             VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'UPDATED', 'EXPIRED')),
  content_hash       CHAR(64) NOT NULL,
  source_url         TEXT NOT NULL,
  expires_at         TIMESTAMPTZ NOT NULL,
  first_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_job_offers_tile_ext UNIQUE (tile_id, external_id)
);

-- Spatial GiST index for fast Haversine / ST_DWithin radius search
CREATE INDEX IF NOT EXISTS idx_job_offers_location
  ON job_offers USING GIST (location);

-- Composite index for on-demand tile click retrieval & expiry cleanup
CREATE INDEX IF NOT EXISTS idx_job_offers_tile_status
  ON job_offers (tile_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_offers_content_hash
  ON job_offers (content_hash);

-- 3. On-Demand Sync Audit Log (records ONLY tile clicks and geo queries)
CREATE TABLE IF NOT EXISTS job_sync_logs (
  id                 BIGSERIAL PRIMARY KEY,
  trigger_type       VARCHAR(16) NOT NULL CHECK (trigger_type IN ('tile_click', 'geo_query', 'tile_refresh')),
  tile_id            VARCHAR(64) NULL REFERENCES job_source_tiles(tile_id) ON DELETE SET NULL,
  query_lat          DOUBLE PRECISION NULL,
  query_lon          DOUBLE PRECISION NULL,
  radius_km          INTEGER NULL,
  cache_hit          BOOLEAN NOT NULL DEFAULT FALSE,
  fetched_count      INTEGER NOT NULL DEFAULT 0,
  created_count      INTEGER NOT NULL DEFAULT 0,
  updated_count      INTEGER NOT NULL DEFAULT 0,
  expired_count      INTEGER NOT NULL DEFAULT 0,
  duration_ms        INTEGER NOT NULL DEFAULT 0,
  connector_note     TEXT NULL,
  executed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Reference Spatial Query (used by /api/jobs/nearby)
-- SELECT
--   id, tile_id, title, city, country, lat, lon, salary_min, salary_max, currency, status, content_hash,
--   ROUND((ST_Distance(location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000.0)::numeric, 1) AS distance_km
-- FROM job_offers
-- WHERE status IN ('ACTIVE', 'UPDATED')
--   AND expires_at > NOW()
--   AND ST_DWithin(location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3 * 1000)
-- ORDER BY distance_km ASC, updated_at DESC;

-- 5. mtcwork.ai.studio User Balance System, Postings & Creator Donations
CREATE TABLE IF NOT EXISTS mtcwork_user_balances (
  user_id            VARCHAR(64) PRIMARY KEY,
  user_name          VARCHAR(120) NOT NULL,
  role               VARCHAR(24) NOT NULL CHECK (role IN ('employer', 'worker', 'creator')),
  available_pln      NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  pending_pln        NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  donated_pln        NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mtcwork_creator_donations (
  id                 VARCHAR(64) PRIMARY KEY,
  method             VARCHAR(16) NOT NULL CHECK (method IN ('blik', 'sms_premium')),
  tier_pln           INTEGER NOT NULL CHECK (tier_pln IN (5, 10, 20)),
  gross_paid_pln     NUMERIC(10, 2) NOT NULL,
  operator_fee_pln   NUMERIC(10, 2) NOT NULL,
  creator_net_pln    NUMERIC(10, 2) NOT NULL,
  donor_label        VARCHAR(120) NOT NULL,
  reference_code     VARCHAR(64) NOT NULL,
  mode               VARCHAR(24) NOT NULL DEFAULT 'recorded_demo',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
