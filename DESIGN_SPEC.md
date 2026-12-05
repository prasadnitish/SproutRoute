# SproutRoute V3 — Binding Design Specification (Locked)

**Status:** **LOCKED** by Nitish (2026-12-04)  
**Scope:** Web (`backend/src/frontend`) and Native SwiftUI iOS (`ios/`)  
**Approved Layout:** **Option A — Unified Trip Workspace** (Phone Pocket Sheet / Desktop 58/42 Split Canvas / Native iOS Bottom `TabView`)  
**Approved Visual Direction:** **Bright Sunlit Botanical + Living Vine 3D + Fun & Friendly Duotone Iconography**

---

## 1. Hard Design Guardrails (Binding)
1. **No purple/blue gradients**, **no glassmorphism** (`backdrop-filter: blur` pills), **no heavy drop shadows** — surface elevation comes from crisp `1px` borders and warm tonal surfaces.
2. **One warm sunlit gradient** is permitted ONLY in marketing-style hero moments (e.g., Paywall Family Pass card, Empty-State Hero): `linear-gradient(135deg, #FFF5D4 0%, #FFE0B8 55%, #E4FAEE 100%)`. Keep gradients out of functional itinerary/packing/account cards.
3. **No arrows on buttons** (`→`, `->`). Name the exact verb (`Save`, `Share`, `Keep`, `Review`, `Start 7-day free trial`).
4. **No colored left borders** anywhere on cards or alerts.
5. **No scroll-triggered fade-in sections**, **no pulsing dots**, **no blurry glows**.
6. **Minimum touch target:** `44×44px` on Web mobile, `44×44pt` on iOS. Zero mid-word breaks under AX-XL Dynamic Type.
7. **Every text/background pairing must pass WCAG AA (`≥ 4.5:1`)** — all locked palette pairings below exceed `6.0:1`.

---

## 2. Locked Color System ("Bright Sunlit Botanical")

| Token | Light Hex | Dark Hex (iOS / Optional Web) | Usage | Verified Contrast |
|---|---|---|---|---|
| `emerald-deep` (Primary) | `#0F6B40` | `#22C55E` | Primary buttons, active day pills, active tab ink | `6.57:1` w/ `#FFFFFF` |
| `emerald-pressed` | `#0B5432` | `#16A34A` | Primary pressed state | `8.92:1` w/ `#FFFFFF` |
| `emerald-bright` (Living Vine) | `#19A95E` | `#4ADE80` | Curved itinerary vine stem, leaf buds, 3D checkmarks | UI accent (`≥ 3:1`) |
| `emerald-soft` | `#E5FAEE` | `#0F291A` | Active tab pill, indoor win chips, checked packing rows | `6.02:1` w/ `emerald-deep` |
| `sun-gold` / `sun-ink` / `sun-soft` | `#F4A61D` / `#7A4A00` / `#FFF5D6` | `#FBBF24` / `#FDE68A` / `#2B1F06` | Passport stamps (`SEA · DEC 12–13`), lunch buds, reel inbox, trial badge | `6.87:1` (`sun-ink` on `sun-soft`) |
| `coral-pop` / `coral-ink` / `coral-soft` | `#E0522D` / `#9E2B0E` / `#FFEDE7` | `#FB7185` / `#FECDD3` / `#2E120C` | Dog/pet buds, pet badges, Places active tab accent | `6.60:1` (`coral-ink` on `coral-soft`) |
| `sky-pop` / `sky-ink` / `sky-soft` | `#0EA5E9` / `#075985` / `#E6F6FE` | `#38BDF8` / `#BAE6FD` / `#0A2230` | Rain/weather umbrella pills, water/aquarium badges | `6.83:1` (`sky-ink` on `sky-soft`) |
| `canvas` | `#FCFBF7` | `#080D0F` | Warm sunlit cream canvas matching splash screen | Base |
| `surface` | `#FFFFFF` | `#141A1C` | Elevated cards, sheets, dialogs, top/bottom bars | Base |
| `tonal` | `#F2F5F1` | `#1C2426` | Segmented control track, secondary chips, skeletons | Base |
| `border-subtle` / `border-strong` | `#E1E8E2` / `#C2D0C5` | `#24322B` / `#384D42` | `1px` hairline card/input/button borders | Structural |
| `ink-primary` / `ink-secondary` / `ink-muted` | `#102018` / `#3E5247` / `#5C6E63` | `#F2F7F0` / `#B8C7C2` / `#94A8A2` | Headings, body copy, metadata | `16.33:1` / `7.9:1` / `5.1:1` |
| `conflict` / `conflict-soft` | `#C22D2D` / `#FEEEEE` | `#FF949E` / `#2E1014` | Itinerary timing clashes (e.g., toddler nap overlap) & destructive danger | `5.62:1` |

---

## 3. Typography & Fun Duotone Iconography
- **Display / Headings (Web):** `Satoshi` (`700` / `900`, `-0.02em` tracking; fallback `Space Grotesk Variable`, system sans).
- **Body / Controls (Web):** `General Sans` (`400` / `500` / `600`, `tabular-nums` on times, temps, counts; fallback `Inter Variable`, system sans).
- **Native iOS:** Semantic Dynamic Type styles (`.title2.weight(.bold)`, `.headline`, `.subheadline`, `.caption.monospacedDigit()`) scaling smoothly through AX-XL.
- **Icons:** Rounded Lucide geometry (`2px` stroke, `round` caps/joins) with **soft warm duotone fills** (`emerald-soft`, `sun-soft`, `coral-soft`, `sky-soft`).
  - **Bottom Navigation (`Plan`, `Trips`, `Places`, `Crew`):** Chunky duotone adventure icons (Compass w/ gold needle, Suitcase, Heart-Pin, Family Crew) that scale `1.12` and tilt `-5deg` when active.
  - **Visual Story Cues Everywhere:** Umbrella on rainy weather, Sun on clear days, visual Crew pills (`Adults`, smiling `Toddler`, `Dog` paw), `38×38px` duotone category tiles on every itinerary stop (Blocks/Museum, Steaming Bowl/Food, Paw/Park, Fish/Aquarium, Pastry/Bakery), and `30×30px` mini visual tiles on packing items.

---

## 4. Deliberate Living Vine & 3D Motion System (Owner-Approved Slower Cadence)

All durations below are tuned so the motion is **clearly apparent and rewarding** without blocking first-tap responsiveness. Under `prefers-reduced-motion: reduce` (Web) / `accessibilityReduceMotion` (iOS), all 3D transforms and slides collapse to `80ms` opacity crossfades (or instant static swaps for errors/counters).

| Motion Moment | Duration | Easing (Web) / Spring (iOS) | Choreography |
|---|---|---|---|
| **Tier 1 — Tactile Touch** (buttons, chips) | `120ms` | `cubic-bezier(0.22, 1, 0.36, 1)` / `.spring(response: 0.24, dampingFraction: 0.88)` | `scale(0.96–0.98)` + tonal shift + iOS haptic |
| **3D Living Vine Stem Draw** | **`850ms`** | `cubic-bezier(0.16, 1, 0.3, 1)` / `.easeOut(duration: 0.85)` | Curved emerald SVG vine draws downward (`stroke-dashoffset`) along left edge of itinerary |
| **3D Leaf Stop Unfurl** (load & day switch) | **`620ms`** (`150ms` stagger) | `cubic-bezier(0.16, 1, 0.3, 1)` / `.spring(response: 0.58, dampingFraction: 0.84)` | Stop cards with tucked leaf corner (`4px 18px 18px 18px`) unfurl from `rotateX(-22deg) rotateY(-12deg) translateY(20px) scale(0.93)` → `0deg / 1` |
| **3D Spatial Detail Sheet + Background Recess** | **`460ms`** | `cubic-bezier(0.16, 1, 0.3, 1)` / native `.sheet` + `.presentationDetents([.medium, .large])` | Background recesses (`scale(0.94) rotateX(2deg)`) as sheet rises (`translateY(48px) rotateX(10deg) → 0`). `Escape` / backdrop closes & restores focus |
| **3D Passport Stamp Slam** (Save trip / Keep place) | **`520ms`** | `cubic-bezier(0.16, 1, 0.3, 1)` / `.spring(response: 0.45, dampingFraction: 0.72)` | Dashed stamp drops from `scale(1.65) rotate(-14deg)` → `scale(1) rotate(-3deg)` + iOS `.impact(.heavy)` + Undo toast |
| **3D Packing Checkbox Leaf Flip** | **`380ms`** | `cubic-bezier(0.16, 1, 0.3, 1)` / `.spring(response: 0.38, dampingFraction: 0.82)` | Checkbox flips `rotateY(0 → 180deg)` into bright emerald checkmark + progress bar fills + Undo toast |
| **Immediate Static Feedback (0ms)** | `0ms` | Static | Error/offline alerts (`role="alert"`), inline validation, destructive confirmations, `tabular-nums` badge counts |

---

## 5. Full-App Coverage Checklist (Every Screen Must Match)
- **Web:** `App.jsx` sticky nav (zero 390px collision), `InputScreen`, `GeneratingScreen`, `ChildAgesCard`, `DestinationPicker`, `RouteReviewPanel`, `ResultsScreen` (`HeroTile` w/ passport stamp + visual crew/weather pills, `ItineraryTile` Living Vine 3D, `PackingChecklist` 3D flip + per-trip storage, `SafetyTile` / `CarSeatCard` / `PetSafetyTile`, `WeatherTile`, `ActivityDetailPanel` 3D spatial dialog w/ `Escape`), `AccountPanel` + `AccountDeletion`, `ShareTripDialog`, `SharedTripScreen`, `ProfileImportModal` (w/ `Escape`), `AiConsentSheet`, `OAuthConsent`.
- **iOS:** Native bottom `TabView` (`Plan`, `Trips`, `Places`, `Crew` — retiring AX-XL-breaking top `modePicker` & floating `appTabBar`), `PlanView` + `RouteReviewCard` + `ChildAgesCard`, `ResultsView` (Living Vine stops, visual weather/crew pills, `PackingSection`, `SafetySection`, `ActivityDetailSheet`), `TripsListView`, `SocialPlacesView` + non-destructive `SocialReview`, `PremiumView`, `ParentAccountView`, `SettingsView`, `ShareExtension`.


## 7. Web V2 Polish Addendum (Approved 2026-12-04)

- **Unified Brand Mark & Launch Splash:** Web uses the exact canonical iOS `tree-route.svg` (`SproutLogo.jsx`, `public/logo.svg`, `public/favicon.svg`) and plays the kid-and-dog launch intro (`public/SproutRouteLaunch.mp4` via `SplashScreen.jsx`) on `#F8F6F0` cream once per session (skippable on click/Escape, reduced-motion fallback, plus a `Replay intro` link on the Home screen).
- **Prompt-First Home Screen (`InputScreen.jsx`):** Open compact header (no oversized boxed banner), prompt composer + `With kids`/`With a pet` toggles + `Plan it` button + vibe chips + 3 compact adventure cards all fit cleanly above the fold on `1280×800`.
- **Animated Generating Screen (`GeneratingScreen.jsx` + `destinationPhotos.js`):** 5-step botanical emerald-to-gold progress trail paired with a local zero-latency destination postcard carousel (`public/postcards/*.jpg`). Postcard rotation is strictly restricted to geographically compatible sets (e.g., Pacific Northwest / Seattle rotates only through `seattle` waterfront and `nature` evergreen boardwalk — never tropical/sandy beaches).
- **Itinerary-First Results Density (`ResultsScreen.jsx` + `HeroTile.jsx`):** Single-row compact trip header + slim horizontal scrolling `SAFETY` ticker strip (pauses on hover, static wrap under reduced motion, pinned `View all safety tips` button) + first-time dismissible curved-arrow coachmark pointing to `Pack` and `Safety` tabs so multiple Living Vine stops sit immediately above the fold.
