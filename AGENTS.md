# Videen — agent notes

Local-first video + AI editor. React 19 + TypeScript + Vite 8 + Tailwind 4, Express/tsx server.

## Commands

- `npm run dev` — dev server (`tsx server.ts`). Set `PORT` to run on a fixed port, e.g. `PORT=12000 npm run dev`.
  Behind a proxy host, Vite blocks the request unless the host is allowlisted:
  `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<host> PORT=12000 npm run dev`.
- `npm run lint` — `tsc --noEmit` (the real gate; run it after every edit).
- `npm test` — engine tests in `src/engine/__tests__/*.test.ts`.
- `npm run build` — Vite build + MCP bundle.

## Layout architecture (src/App.tsx)

Two shells, chosen by viewport width (`isWide`, >= 1024px):

- **Wide** — preview + transport in the main column, timeline full-width below a drag handle,
  right rail (`sidebarOpen`) holds the AI panel, captions/audio, export, or the clip inspector.
- **Narrow** — stacked: preview on top, then the workspace (timeline or panel body), then `ToolDock`.
  A panel replaces the timeline rather than stacking under it; a `← Timeline` header closes it.

`previewPct` drives the narrow split (percent of main), `timelineH` drives the wide one.
Both persist to localStorage and reset on double-click of the drag handle.

## UI conventions

- Panel bodies scroll in their own `flex-1 min-h-0 overflow-y-auto studio-scroll` container.
  Never let a panel grow the page — check for horizontal page scroll after any layout change.
- Avoid `justify-center` inside a scroll container; content taller than the box becomes
  unreachable. Use `my-auto` on the child instead.
- Empty states are HTML overlays over the canvas, not text painted into the canvas bitmap
  (canvas type is scaled down with the preview and becomes unreadable).
- Tool dock (`ToolDock.tsx`) is the only tool entry point: 8 items, 4x2 on phones.
- Interactive controls need an accessible name; icon-only buttons get `aria-label`.

## Verification workflow

Playwright is a devDependency. Screenshot + QA scripts used during UI work live in `/tmp`
(`shot.mjs`, `qa.mjs`, `fx.mjs`) and run against `http://127.0.0.1:12000`. QA asserts: no
console errors, no horizontal page scroll, all 8 dock tools fully visible, panel scroll health,
timeline scrollable, keyboard resize on the separator.
