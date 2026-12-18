# Videen UI changes — what actually changed

Most of these fixes are invisible in screenshots because they are accessibility, keyboard, semantics, performance and correctness fixes. The visible visual ones are subtle restyling (fonts, flat surfaces, casing), not a redesign.

## Commit 1 — `9d3573e` branding, fonts and hub cleanup
- Replaced template leftovers: Videen logo/mark instead of an "R" avatar; storage key migrated from `royalcut_split_v1` to `videen_split_v1` (old saved data still loads via fallback); `package.json` name/version updated from `react-example`.
- Removed Google Fonts network request; self-hosted IBM Plex Sans and IBM Plex Mono (4 woff2 files in `public/fonts/`) — works offline, no third-party request.
- Removed AI-slop styling on the Projects Hub: uppercase eyebrow labels deleted, "A · B · C" middot metadata strings replaced, gradient/glow surfaces flattened, `transition-all` replaced with specific transitions.
- Hub cards reworked from the uniform rounded template kit to a flatter, cleaner layout; removed "→" appended to links.

## Commit 2 — `74d3a5e` modal and top bar accessibility
- All icon-only modal close buttons got `aria-label="Close dialog"` (12 instances) and icons marked `aria-hidden`.
- Modals now close on Escape, trap keyboard focus inside while open, restore focus to the trigger on close, and have accessible dialog names.
- Top bar project title became a real heading; PWA install icon button has an accessible name on mobile.

## Commit 3 — `303e654` keyboard access and touch targets
- Added a "Skip to workspace" link and `<main>` landmark plus an `<h1>` in the editor view.
- Timeline trim handles (role=slider) are focusable and move with arrow keys; the preview canvas can be toggled with keyboard play/pause.
- Added an `aria-live` region for status announcements.
- Mobile touch targets raised toward ≥44px on preview, timeline and modal controls.
- Added overscroll containment so mobile scrolling does not drag the page.

## Commit 4 — `ecf6023` forms, contrast, text cleanup
- AI Studio textareas and caption textarea/inputs got proper labels/aria-labels and names (no more placeholder-only fields).
- Secondary text contrast raised and tiny 10–11px metadata bumped where it carried real info.
- Remaining middot ("A · B") metadata strings removed across AI/captions panels.
- Removed low-contrast decorative icons where they carried no information.

## Commit 5 — `0408476` images, overflow and small fixes
- Images now set intrinsic width/height where needed and below-fold media lazy-loads, reducing layout shift.
- Long text ellipses fixed in several panels; contrast cleanup in waveform editor, chat clip player, clip inspector, export panel, guide overlay, media picker and PWA button.
- Hub search/tab state synced with the URL; destructive actions ask for confirmation; long lists use `content-visibility` to render faster.
- Shared focus-visible ring style applied to interactive controls.

## Not done (recorded as partial in the audit)
- Full React context split/memoization for re-render performance.
- Some caption numeric controls still rely on less explicit labels.
- Some intentionally dark surfaces remain dark.
- Modal/AI sub-tab state not fully URL-synced.

## Why the before/after screenshots look similar
- Commits 2–5 change behaviour, keyboard navigation, screen-reader labels, focus, touch target size and performance — not pixels.
- Commit 1's visible changes (fonts, flatter cards, no eyebrows/middots) are modest at screenshot scale; the page still uses the same layout structure.
- This was a quality hardening pass, not a visual redesign. If a visible new look is wanted, that is a separate design task.

## Checks run
- `tsc --noEmit` clean, `npm test` 25/25 pass, `npm run build` succeeds.
- Playwright pass: 0 console/page errors, IBM Plex loaded locally, 0 Google Fonts requests, Escape closes modal, skip link and editor `h1` present.
- Server `http://127.0.0.1:3000/` HTTP 200.
- Before/after screenshots: `docs/ui-shots/before/` and `docs/ui-shots/after/` (10 PNGs each).
