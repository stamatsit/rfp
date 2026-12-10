-- 015: Client portal presets per client, and non-destructive saves.
--
-- A library photo is its untouched original (role 'original'). Saving edited
-- work from the toolkit adds, linked to that original by source_id:
--   'export'  the finished file (what Download gives), with the edit settings in `edits`
--   'working' the edited pixels before sizing and framing, so reopening restores them
-- Re-saving replaces the export and working rows; the original is never rewritten.
-- Every existing row is an original with no edits, so nothing changes for them.

ALTER TABLE portal_images
  ADD COLUMN IF NOT EXISTS source_id   uuid REFERENCES portal_images(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS role        text NOT NULL DEFAULT 'original',
  ADD COLUMN IF NOT EXISTS edits       jsonb,
  ADD COLUMN IF NOT EXISTS block_label text,
  ADD COLUMN IF NOT EXISTS staff_email text;

ALTER TABLE portal_images DROP CONSTRAINT IF EXISTS portal_images_role_check;
ALTER TABLE portal_images ADD CONSTRAINT portal_images_role_check
  CHECK (role IN ('original', 'export', 'working'));
ALTER TABLE portal_images DROP CONSTRAINT IF EXISTS portal_images_source_check;
ALTER TABLE portal_images ADD CONSTRAINT portal_images_source_check
  CHECK ((role = 'original') = (source_id IS NULL));

CREATE INDEX IF NOT EXISTS portal_images_source_idx ON portal_images (source_id);
CREATE UNIQUE INDEX IF NOT EXISTS portal_images_one_derived_idx
  ON portal_images (source_id, role) WHERE source_id IS NOT NULL;

-- Exact sizes per client, set by Stamats (no client controls). A client with
-- rows here sees only these in the toolkit; a client without keeps the generic list.
CREATE TABLE IF NOT EXISTS portal_client_presets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  label      text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  width      integer NOT NULL CHECK (width BETWEEN 1 AND 10000),
  height     integer NOT NULL CHECK (height BETWEEN 1 AND 10000),
  note       text,
  sort       integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, label)
);
CREATE INDEX IF NOT EXISTS portal_client_presets_client_idx ON portal_client_presets (client_id, sort);
ALTER TABLE portal_client_presets ENABLE ROW LEVEL SECURITY;

-- Naming guidance per client (shown as a hint; names are tidied, never rejected).
CREATE TABLE IF NOT EXISTS portal_client_settings (
  client_id      uuid PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  naming_hint    text,
  naming_example text,
  updated_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE portal_client_settings ENABLE ROW LEVEL SECURITY;

-- Coe College: block sizes from Crystal Weber's "Image Specs" (Basecamp 10400704308,
-- 2026-12-10). Degree Banner and Directory Banner follow the stated ratio (Crystal's call).
INSERT INTO portal_client_presets (client_id, label, width, height, note, sort)
SELECT c.id, v.label, v.width, v.height, v.note, v.sort
FROM clients c
CROSS JOIN (VALUES
  ('Homepage Banner',              1280,  720, '16:9', 10),
  ('Image Slide Showcase',         1920,  822, '21:9', 20),
  ('Background Image',             1920,  822, '21:9', 30),
  ('Image Banner (Department + Section)', 1920, 822, '21:9', 40),
  ('Degree Banner',                 800,  900, '16:18', 50),
  ('Checkerboard',                  655,  368, '16:9', 60),
  ('Card Image',                    379,  213, '16:9', 70),
  ('Card Icon',                      72,   72, 'square', 80),
  ('Testimonial',                   282,  282, 'square', 90),
  ('Directory Banner',              258,  344, '3:4', 100),
  ('Pathways Banner',               258,  458, '9:16', 110),
  ('Vertical Video Feature',        258,  458, '9:16', 120)
) AS v(label, width, height, note, sort)
WHERE c.id = '6939d244-fbb7-4cf7-8e83-84ce160c3b71'
ON CONFLICT (client_id, label) DO UPDATE
  SET width = EXCLUDED.width, height = EXCLUDED.height, note = EXCLUDED.note, sort = EXCLUDED.sort;

INSERT INTO portal_client_settings (client_id, naming_hint, naming_example)
VALUES ('6939d244-fbb7-4cf7-8e83-84ce160c3b71', 'Page title + description', 'what-is-coe-like-get-involved')
ON CONFLICT (client_id) DO UPDATE
  SET naming_hint = EXCLUDED.naming_hint, naming_example = EXCLUDED.naming_example, updated_at = now();
