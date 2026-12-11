# Migration Hub mockup

Clickable, hard-coded mockup of the Migration Hub product, built inside the existing app so the team can see exactly what it would look like once built. No backend, no database, no real persistence. Local React state handles interactions (approve, apply fix, tab switches, copy-to-clipboard).

## Route

`/migration-hub` with `?tab=` search params for screen switching.

Tab values: `process`, `overview`, `editor`, `client`, `queue`, `rulebook`, `qa`, `launch`.

## Access

Gated to `ERIC_ONLY` via `featureAccess.ts` (same pattern as Pitch Deck Designer). Shows in the NavRail behind that gate.

## Client: Coe College

All sample data uses Coe College. CMS is Modern Campus (Omni CMS), go-live 12/15/2026. Brand tokens (Montserrat, EB Garamond, Figtree, crimson #880011, gold #D3902F) appear only in the preview panes, not in the app chrome. Google Fonts are loaded on demand when the page mounts.

## Sample content

The Nursing (BSN) degree page is used throughout Editor, QA, Build Queue, and Client Review. It includes deliberate errors for the checks panel to catch:

- Meta description 161/155 (over limit)
- Oxford comma in intro (Coe style: no Oxford comma)
- Button text "Apply to Coe" not uppercase (should be "APPLY TO COE")
- Italic emphasis on "Nursing" (a key noun; should be a function word like "a")
- Testimonial quote 98/50 (over limit)
- "Admissions" instead of "Admission"

QA screen shows: H1 italic emphasis lost, meta description missing from built page, CTA text changed after approval.

## Files

### New files
- `packages/client/src/pages/migration-hub/MigrationHub.tsx` - Main shell with tab navigation
- `packages/client/src/pages/migration-hub/mockData.ts` - All hard-coded sample data
- `packages/client/src/pages/migration-hub/ProcessMap.tsx` - Screen 1: 8-stage process map, comparison table
- `packages/client/src/pages/migration-hub/ProjectHub.tsx` - Screen 2: PM dashboard with KPIs, pipeline, sections
- `packages/client/src/pages/migration-hub/CopyEditor.tsx` - Screen 3: Three-panel editor with Coe preview
- `packages/client/src/pages/migration-hub/ClientReview.tsx` - Screen 5: Client review portal
- `packages/client/src/pages/migration-hub/BuildQueue.tsx` - Screen 6: Kanban queue with build packet
- `packages/client/src/pages/migration-hub/RulebookHelp.tsx` - Screen 7: Q&A chat, rule detail, decisions
- `packages/client/src/pages/migration-hub/QAReport.tsx` - Screen 8: Field comparison, structural checks
- `packages/client/src/pages/migration-hub/LaunchCenter.tsx` - Screen 9: Checklist, redirects, sign-offs

### Changed files
- `packages/client/src/App.tsx` - Added lazy import and route for `/migration-hub`
- `packages/client/src/lib/featureAccess.ts` - Added `MIGRATION_HUB_ALLOW` (= ERIC_ONLY)
- `packages/client/src/components/NavRail.tsx` - Added Migration Hub entry with GitMerge icon
- `packages/client/src/components/AppHeader.tsx` - Added page config for breadcrumb
- `docs/IN_PROGRESS.md` - Added entry

## Decisions

- Used tabs with search params (matching MigrationMatrix pattern) rather than nested routes, for simplicity.
- Used indigo accent color for the Hub chrome (matching the concept mockups' purple accent) rather than the MigrationMatrix's crimson.
- Coe brand fonts loaded via Google Fonts link injected on mount, not added to index.html, so they only load when this page is visited.
- Client review screen has a crimson header to feel client-facing but uses the same component patterns as the rest of the app.
- Sample data badge visible on data screens per the original concept.

## What is left

- Not deployed. Lives on branch `migration-hub-mockup`.
- No dark mode testing done on the Coe preview panes (they have inline styles for the brand colors, which don't respond to dark mode).
- No mobile responsive testing beyond the Mobile preview toggle in the editor.
- No real data, no backend, no API calls. This is a pure mockup.

## Decision 2026-12-10

Everything is 100% contained in Migration Hub. No Microsoft 365 Copilot, no SPFx embed, no Word or SharePoint round trips. The Copilot tab was removed (Eric's call).

## Copy editor = the real Coe template (2026-12-10)

- Source of truth: Figma file "Coe-Website" (`6rzblHKPITyv01vhYO7Dlb`), frame **Degree Detail** (`1:2590`). Generated with the Figma MCP, kept at design values in `coe-template/CoeDegreeTemplate.tsx`, rendered at 1280px and scaled to fit.
- Copy lives in `coe-template/nursingContent.ts`. **Fields follow the template exactly**: if the template has no slot (e.g. meta description), the editor has no field. Eric's rule for Coe.
- Checks are hidden by default behind the "Checks" button; QA highlights on the page show only while the panel is open.
- Deliberate deviations: Font Awesome 7 Duotone glyphs (paid) are lucide icons; banner and testimonial use Coe Nursing photos from coe.edu; Timeline stripe pattern cropped from Figma's render (code export omits pattern fills).
- Testimonial is Cierra Nickerson '19, quote verbatim from coe.edu's Nursing page. Never attach a "fix" to a real person's words.

## Simplified UI (2026-12-10)

Eric found the prototype "a tad overwhelming". Redesigned against the AOS UI reference library:
- Left sidebar in workflow order replaces the 8 equal tabs (Attio, Squarespace). Default view is Overview; "How it works" (old Process tab) moved to a Reference group with Rulebook.
- One visual language in `ui.tsx`: hairline Panel, status as dot plus word (PandaDoc), indigo only on the primary action. No coloured callout boxes.
- Overview: Supabase metric tiles plus one Needs attention list. Build: HubSpot board with the packet as a side record. QA: Spellbook issues first, passing checks folded. Launch: Squarespace grouped checklist plus one go-live card. Client review: Aboard document approval. Rulebook: Resend ask box plus docs-style rule list. How it works: Mercury numbered steps.
- The copy editor demo (live edits, checks, fixes, sign-off flow, reset) is unchanged in behaviour.

## Connected demo and Pages registry (2026-12-10)

Still a prototype: sample Coe data, no backend, nothing writes to the DB.

- One shared demo state (`demoStore.ts`, sessionStorage `migration-hub:demo:v2`) drives every view, so one page (Nursing BSN) can be walked end to end: write and fix checks, CM approves, client approves in the portal, build, QA sends fixes, fix and pass.
- `DemoGuide.tsx` in the sidebar tracks those 6 steps with "Go there" and Reset demo.
- Client review renders the real template (`ScaledPage.tsx`) with a Compare view against the legacy text. Approve or request changes from there; the editor no longer approves on the client's behalf.
- Build and QA react to the state: locked or empty before approval, then Mark built, Send fixes, Fixes done, passed. Overview's built count goes up by one.
- Pages view (`PagesView.tsx`, `pages.tsx`): filter chips, a table, and a record view with a browser-chrome preview, Details, and an Activity tab. Deep link `?tab=pages&page=<id>`.
- Two more Figma templates: Directory Detail (1:2070) and News Article (1:1539), filled with real coe.edu faculty and news text. Lucide icons stand in for Font Awesome.
- The Browser title field was removed from the build packet, because the template has no slot for it.
- The Rulebook works locally: ask (keyword match), open questions, log a decision. Launch downloads real CSV, .htaccess and nginx redirect files.
