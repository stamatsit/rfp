ALTER TABLE portal_client_settings DROP CONSTRAINT IF EXISTS portal_client_settings_formats_check;
ALTER TABLE portal_client_settings DROP COLUMN IF EXISTS help_enabled;
ALTER TABLE portal_client_settings DROP COLUMN IF EXISTS formats;
ALTER TABLE portal_client_settings DROP COLUMN IF EXISTS enhance_enabled;
