# Image Toolkit redesign

Status: live on production (2026-12-10). Eric gave the go-ahead to ship and to add the follow-ups below.

## What changed
- `packages/client/src/pages/ImageConverter.tsx`: new render only, logic untouched. Action bar (name, status, Download, Save), then three columns: sizes list (left), dark stage with mode pill, crop bar and filmstrip (center), inspector (right). New start screen. Applies to the portal, the staff client workspace and `/convert`.
- `packages/client/src/pages/portal/LibraryView.tsx`: My Photos with sticky toolbar, search by name, filter chips with counts, sort, grid and list views, hover actions, drop anywhere to upload.
- `packages/client/src/pages/portal/PortalShell.tsx`: full-width header.
- `toolkitApi.libraryHref`: link from the start screen to the library.
- One accent system: ink `#0c0e13` plus Stamats red `#C41230`. The old emerald, purple, blue and pink accents are gone from the toolkit and from `BorderShadowCard`.
- Styles live in the `<style>` block at the end of `ImageConverter.tsx` (`.tk-root`, `.tk-panel`, `.tk-stage`, `.tk-sec`, `.tk-row`, sliders).

## Decisions
- Size presets are a list, not a dropdown. Clicking one enters crop; Apply Crop commits it.
- Per-client limits (Coe: WebP only, no Enhance, no Alt Text, no help, no Capture from URL) are unchanged and re-verified.
- Mockup that was approved: `mockups/toolkit-v2/index.html` in the main checkout.

## Also fixed along the way (already on production)
- `api/portal.ts` now connects with `prepare: false`. Behind the Supabase pooler, prepared statements made saves fail intermittently with "Save failed" (500, "prepared statement does not exist").

## References followed (AOS UI library)
Adobe Express, Canva, Square site editor, Circle, Hume AI, Air, Gamma (card grid with filter tabs and grid/list switch). Patterns only; mobbin_url was empty in the results.

## Follow-ups shipped the same day
- Low-resolution warning: an amber triangle on a size row when the photo cannot fill that size.
- In-app confirm dialog (`lib/confirmDialog.tsx`, self-mounting) and toasts replace every browser alert and confirm in the toolkit and My Photos.
- Shortcuts: left and right arrows between photos, Enter applies a crop, Cmd/Ctrl+S saves (downloads when there is no library).
- Sliders show a filled track.
- My Photos: bulk download and bulk delete on the selection bar.

## Deliberately not built
- Several sizes of one photo saved in one pass. The library keeps one edited version per original (a new export replaces the old one), so this needs a data model change first.
- `api/index.ts` and `packages/server/src/db/index.ts` still connect without `prepare: false`. Three days of production logs show the prepared statement error only on the portal, so they were left alone.

## Left to do
- Remove test accounts afterwards (`eric.yerke+coetest@stamats.com`, `portal.e2e@stamats.com`).
- Not yet tested in real Safari or on a physical phone.
