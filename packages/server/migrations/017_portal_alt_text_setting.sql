-- alt_text_enabled: the Alt Text box (manual and AI Generate) in the portal toolkit.
ALTER TABLE portal_client_settings ADD COLUMN IF NOT EXISTS alt_text_enabled boolean NOT NULL DEFAULT true;
-- Coe College: no alt text (Eric, 2026-12-10).
UPDATE portal_client_settings SET alt_text_enabled = false, updated_at = now() WHERE client_id = '6939d244-fbb7-4cf7-8e83-84ce160c3b71';
