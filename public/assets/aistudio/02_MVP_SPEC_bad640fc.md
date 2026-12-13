# MVP Specification (`v0.1`): Scope, UX & Acceptance Criteria

## 1. Scope Matrix (`v0.1` vs Deferred)

| Feature Area | In `MVP v0.1` (Ship Now) | Deferred (`v0.2+`) |
| :--- | :--- | :--- |
| **Media Assets** | Multi-image upload, `.mp4`/`.mov`/`.webm` video clips, `.mp3`/`.wav`/`.m4a` audio upload, IndexedDB persistence | GIF/WebP animated sticker layers, stock asset search |
| **Clip Controls** | Reorder cards, duplicate/delete, video `in`/`out` trim, playback `speed`, clip mute/volume, `cover`/`contain` fit | Multi-layer picture-in-picture video tracks, chroma key |
| **Animations** | Declarative `from -> to` tweens (`scale`, `x`, `y`, `rot`, `opacity`) + easing (`linear`, `easeIn`, `easeOut`, `easeInOut`, `spring`) | Arbitrary multi-stop cubic-bezier keyframe curve editor |
| **Transitions** | `cut`, `fade`, `flash`, `slideLeft`, `zoom` (with configurable duration) | Custom GLSL/WebGL shader transitions |
| **Effects (FX)** | Built-in Canvas presets (`snow`, `filmGrain`, `vignette`, `lightLeak`, `shake`, `progressBar`) + **Sandboxed Custom JS FX Vault** | Node-based FX graph |
| **Captions** | Manual paste / `.srt` / `.vtt` import, auto-timing helper (split evenly across voiceover), font/size/`y`/color styling, `pop`/`fade`/`slideUp` presets | Word-level STT auto-alignment (future cloud plugin only) |
| **Aspect Ratios** | Instant switch + preview: `9:16`, `1:1`, `16:9`, `5:4` + optional safe-zone overlay (TikTok/Reels/X) | Custom arbitrary pixel resolutions |
| **AI Editing** | **1-Tap Clipboard AI Bridge** (`Copy Brief` / `Paste AI Ops`), **BYOK Chat Drawer** (OpenAI-compat / Gemini / Anthropic / Groq), 20-step Undo | Multi-turn autonomous vision inspection of frames |
| **Export** | Deterministic `Mediabunny` MP4 (`720p` default, `1080p` option, `24/30` fps), Wake Lock, Share-to-Photos + Download, `.studio.json` project backup | Cloud/CLI batch render script export |

---

## 2. Mobile Portrait Layout (`390px` First)

```text
+---------------------------------------+
| [Ratio: 9:16 v]  [Undo] [Redo] [Save] |  <- Sticky Top Bar (44px)
+---------------------------------------+
|                                       |
|        Live Canvas Preview            |  <- Pinned ~38% viewport height
|      (Tap to Play/Pause + SafeZone)   |     Scales cleanly to fit ratio
|     [▶] 00:08.4 / 00:24.0 [===o---]   |
+---------------------------------------+
| [1. Clips] [2. Text/Audio] [3. AI/Out]|  <- 3 Thumb Tabs
+---------------------------------------+
| + Add Media (Img / Video / Audio)     |
|                                       |
| ┌───────────────────────────────────┐ |
| │ #1 [Thumb] Hook Clip  (2.8s)  ▲ ▼ │ |  <- Scrollable Bottom Deck (~62%)
| │ Trim: 1.2s–4.0s | Anim: zoomIn    │ |     Tapping opens compact bottom
| │ FX: [snow] [vignette] [+FX]       │ |     sheet for sliders/tweens
| └───────────────────────────────────┘ |
| ┌───────────────────────────────────┐ |
| │ #2 [Thumb] Scene 2    (3.2s)  ▲ ▼ │ |
| └───────────────────────────────────┘ |
+---------------------------------------+