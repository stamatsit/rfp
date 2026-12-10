-- Per-client toolkit limits, set by Stamats (no client controls).
-- enhance_enabled: AI Enhance (Replicate) shown and allowed for the client's users.
-- formats: output formats the client may export and save; NULL means all.
-- help_enabled: the AI help button in the portal.
ALTER TABLE portal_client_settings ADD COLUMN IF NOT EXISTS enhance_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE portal_client_settings ADD COLUMN IF NOT EXISTS formats text[];
ALTER TABLE portal_client_settings ADD COLUMN IF NOT EXISTS help_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE portal_client_settings DROP CONSTRAINT IF EXISTS portal_client_settings_formats_check;
ALTER TABLE portal_client_settings ADD CONSTRAINT portal_client_settings_formats_check
  CHECK (formats IS NULL OR (cardinality(formats) > 0 AND formats <@ ARRAY['png','webp','jpeg']::text[]));

-- Coe College: WebP only, no AI Enhance, no AI help button (Eric, 2026-12-10).
INSERT INTO portal_client_settings (client_id, enhance_enabled, formats, help_enabled)
VALUES ('6939d244-fbb7-4cf7-8e83-84ce160c3b71', false, ARRAY['webp'], false)
ON CONFLICT (client_id) DO UPDATE SET enhance_enabled = false, formats = ARRAY['webp'], help_enabled = false, updated_at = now();
