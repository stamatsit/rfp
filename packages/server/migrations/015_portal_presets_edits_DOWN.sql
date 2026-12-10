-- Rollback for 015. FIRST remove the storage objects of edited saves, or they
-- are orphaned in the portal-images bucket: list them with
--   SELECT storage_key FROM portal_images WHERE source_id IS NOT NULL;
-- and remove those keys with the service role (storage.from('portal-images').remove).
-- This file then deletes the export/working rows (originals are kept) and drops
-- the new columns and tables.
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
