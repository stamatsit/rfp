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

## Plan, write, export (2026-12-10, round 3)

Still a prototype: sample data, nothing writes to the DB.

- **Plan templates** (`TemplateStudio.tsx`, `template-studio/`, `contentModel.ts`): step 0. A content strategist plans each page type's sections and slots (type, character limit, required, guidance, example) before design, with a wireframe and a writer view. Statuses: Drafting, With CM, In design, Designed. Downloads a Markdown design brief. Examples are the copy in Coe's current Figma templates (Nursing, Kelly Siems, the Goldwater story). Scholarship Detail is a sample page type that is not designed yet.
- **The model drives the editor**: limits and guidance changed in Plan templates show up in the writer's counters straight away (`slotFor`).
- **Writer panel** (`WriterPanel.tsx`), four modes:
  - Fields: collapsible sections with ready counts and counters per field.
  - Document (`DocumentView.tsx`): the whole page as one flowing doc shaped by the template; Enter moves to the next block; accent words show in crimson. "Paste a filled template" reads the Field by field export shape back into the right fields.
  - Focus: one field at a time, with guidance, an example and the old copy.
  - Old page: the live coe.edu Nursing text (fetched Dec 10), to replace or add to the selected field.
- Click any text on the live preview to edit it. Paste cleanup strips hidden characters, non-breaking spaces, bullets and double spaces.
- **Ask an expert**: send one field to an expert. In the demo the reply comes from the real coe.edu pages (32.8 course credits, no unverified 95 percent claim). Replies never overwrite copy; the writer accepts or keeps their own.
- **Export** (`ExportCenter.tsx`, `exporters.ts`): every export in one place. Field by field (recommended), CSV, Omni CMS page file (draft format, region names to confirm), clean HTML, JSON, Markdown, the redirect map, and an Everything zip. Scope: approved, all, or chosen pages. The editor's Copy HTML button is now Export. Word export was removed: the 12/10 decision rules out Word round trips.

## Idea: content model to Figma to builder (2026-12-10, not built)

Eric's idea: plan the content template in the app first (Plan templates), send it to Figma from the app, then bring the designed result back into the visual builder (copy editor preview and block library).

### What is possible

- **App to Figma (push).** The Figma REST API cannot create layers. Only the Plugin API can, and the Figma MCP `use_figma` tool runs Plugin API code. Two ways to do it:
  1. **Server-side agent.** The app calls Claude with the remote Figma MCP connected through each user's Figma sign-in. Claude builds a wireframe page from the content model using real Coe library components, then names each text layer with its slot path (`intro.h2`).
  2. **A small Stamats Figma plugin.** It pulls the content model JSON from the app and builds the frames the same way. This costs no model calls and gives the same result every time.
- **Figma to app (pull).** This works today, read only, with the REST API or MCP `get_metadata`. We already did it by hand: the Kitchen Sink frame lists named Coe component instances (Degree Banner, Accordion, Timeline), which map to blocks, and their text layers map to fields. Figma webhooks (file version updated) can trigger a fresh pull.
- **Into the visual builder.** Block order, slots and copy come back automatically. Pixel rendering still relies on the hand-built React block for each Coe component. A Figma component with no React block shows its Figma screenshot as a placeholder and is flagged "needs a block".

### Constraints

- **Layer contract.** Slot layers must be named by path, or the pull can't match fields. Anything unmatched gets flagged as drift, never guessed.
- **Edit access.** Pushing needs edit access to the target file. Stamats org files are view only for Eric, so a push goes to a new file or branch with edit rights, or someone grants a seat.
- **Contained decision.** The 12/10 decision ruled out Copilot, SPFx and Word or SharePoint. Figma is already part of the workflow, but a connector or plugin is a new outside piece, so it needs a yes.

### Proposed order

1. Pull first: Figma to the app's block library and limits. It is read only and low risk, and it settles the template versus Figma limit conflicts with the design as the source of truth.
2. Push: content model to a Figma wireframe page built from Coe components.
3. Diff: on each Figma version, show what changed against the content model.

## Coe block library, Figma match, review fixes (2026-12-10, round 4)

- **Block library.** Plan templates now has a "Coe Standard Content Template" card. It holds the Word template block by block: Page Details plus 19 blocks and 118 fields, with directions and limits copied word for word. The explainer copy sits in a closed "How to use this block" section. Blocks and fields are editable, there is a Document view in Word order, and the template downloads as .md. Deep link: `?tab=templates&model=coe-template`.
  - Files: coeTemplate.ts, block-library/, assets/coe-template/ (27 Word images plus 18 Figma frames).
- **Figma examples.** Each block shows its Figma frame from the Kitchen Sink page (6rzblHKPITyv01vhYO7Dlb), linked by node id. Image Showcase has no frame. The library agent's report lists every Word versus Figma mismatch (extra buttons, missing titles, limits Figma exceeds) for Coe to rule on. No fields were invented.
- **Writer guidance.** CoeNotes.tsx shows the template's direction under each field, and amber notes where the template and Figma limits disagree. Invented limits were removed. The only real limits are testimonial name 22 and faculty link 20.
- **Docs review fixes.**
  - Roles: CM review is credited to "Content manager", since the docs name no CM. Crystal is the MM and is now listed as a builder.
  - Names: Matt writes Nursing, and Debbie and Brian appear without invented initials.
  - Reviewer and host: "Coe reviewer" replaces the invented reviewer name, and "staging" replaces dev.coe.edu.
  - Counts: template page counts total 398, Degree Detail is 65, and the approved count is 293.
  - Smaller fixes: copy is v4 everywhere. Platforms read WordPress and Cascade next, then Drupal. The Washtenaw template alert was removed. The Word export was removed per the 12/10 decision.
- **Open conflicts for Coe.** Limits differ between the template and Figma. Italic "and" in builder instructions and in Figma. News headline case and date style.

## Simplification pass and section composer (2026-12-10, round 5)

Eric's call: the tool was getting bloated. Keep everything it does, but make the flow obvious. "Components" are called **sections** at Stamats.

- **One line through the work.** The sidebar is now Pages (home), then numbered steps: 1 Plan, 2 Write, 3 Review, 4 Build, 5 QA, 6 Launch. The old Overview is the top of Pages: four stats, one pipeline bar and "Needs attention". Export is no longer a sidebar item; it is a button on Pages, Write, Build and Launch (`?tab=export` still works). Rulebook and How it works live in a Help drawer ("Help and rules"). Old links still resolve: `?tab=overview` goes to Pages, and `?tab=rulebook` or `?tab=process` opens Help.
- **Roles ("Viewing as").** Each role sees only its steps. Migration manager sees all 7 items, Writer or CM sees 4 (Pages, Plan, Write, Review), Builder or QA sees 3 (Pages, Build, QA), and Client reviewer sees Review only. The role is saved per tab in sessionStorage (`migration-hub:role:v1`). This is a prototype view switch, not permissions. Files: roles.ts and MigrationHub.tsx.
- **Write.** Two modes, Fields and Document. Focus (Cmd Shift F) and Old page are toggles beside them, not extra modes.
- **Export.** It shows the recommended format first; the other five sit under "More formats".
- **Demo guide.** It shows only the current step; "All steps" expands the list.
- **Plan.** Templates and Sections, with the drag and drop section composer. The Figma design sits behind a closed "Design reference" toggle, because planning is pre-design. Details are below.
- **UI references (AOS library):** Snowflake (switch role from the account menu), Slack (help side panel), Zapier (numbered step rail).
- **Tests:** verify-shell.mjs covers the nav, roles, old links, Help, Export reachability, Write toggles and mobile at 390. The other scripts were updated for the renamed controls.

### Plan and the section composer (round 5 detail)

- **Plan** has one header with a Templates and Sections switch (`&plan=sections`; old `model=coe-template` links still land on Sections).
- **Templates** shows cards for Degree Detail, Directory Detail, News Article and Scholarship Detail, plus "New template".
- **Composer:**
  - The section library on the left is searchable and grouped, with a "New sections (need design)" group. Drag or press +.
  - The page sits in the middle, between fixed site-wide header and footer bars. Reorder by mouse drag, by keyboard (Space, arrows, Space), or with the up, down and remove buttons. Remove has Undo.
  - The fields of the selected section show on the right.
  - "New section" lands with "Needs design" and a hand-off to Figma note.
  - Soft rules warn and never block.
  - The header has a single status menu, Saved, Export PNG, Download (.md) and Reset.
- **Wireframe or Coe design.** A canvas switch, Wireframe by default. "Coe design" swaps each existing section for its Figma frame, captioned "Existing Coe design, Figma <node>". New sections, and sections built into a page type, stay as wireframes with a note. The choice is remembered (`migration-hub:plan-view:v1`).
- **Export PNG** exports what you see: `<template>-wireframe.png`, or `<template>-coe-design.png` with real frames and wireframes where no design exists yet. It is drawn on a canvas, with no new dependency.
- **Sections view** leads with a gray structure wireframe. The Figma frame and Word images sit behind a closed "Design reference: Existing Coe design".
- **Writers.** Write keeps the approved DEGREE_DETAIL. A changed Degree Detail stack shows "Saved as a draft. Writers keep the approved Degree Detail until this version is approved."
- **Files:** plan/Composer.tsx, plan/Wire.tsx, plan/shapes.ts, plan/compositions.ts (`migration-hub:compositions:v1`), plus a rewritten TemplateStudio.tsx. template-studio/Wireframe.tsx was deleted.
- **References (AOS library):** Relume (section picker, moving a section), Shopify theme editor (section tree), Wix (add section by purpose).
- **Tests:** verify-plan.mjs, verify-design.mjs and verify-link.mjs.
