-- Rollback for 015. Run scripts/portal-derived-cleanup.mjs FIRST if any edited
-- saves exist: it removes their storage objects. This file deletes the
-- export/working rows (originals are kept) and drops the new columns and tables.
DELETE FROM portal_images WHERE source_id IS NOT NULL;
DROP INDEX IF EXISTS portal_images_one_derived_idx;
DROP INDEX IF EXISTS portal_images_source_idx;
ALTER TABLE portal_images DROP CONSTRAINT IF EXISTS portal_images_source_check;
ALTER TABLE portal_images DROP CONSTRAINT IF EXISTS portal_images_role_check;
ALTER TABLE portal_images
  DROP COLUMN IF EXISTS staff_email,
  DROP COLUMN IF EXISTS block_label,
  DROP COLUMN IF EXISTS edits,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS source_id;
DROP TABLE IF EXISTS portal_client_settings;
DROP TABLE IF EXISTS portal_client_presets;
