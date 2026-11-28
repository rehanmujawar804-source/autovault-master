# Hyperframes Composition Brief: AutoVault

## Objective
Create a premium 23-second product-launch video for AutoVault for LinkedIn and Instagram.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: vertical — 1080x1920
- Duration: 23.0 seconds (690 frames @ 30fps)

## Source Material
- Project root: `c:\Users\rrmss\Desktop\autovault-master-master`
- Primary files read:
  - `src/app/dashboard/page.tsx` (ERP Mission Control, Executive Command Snapshot, Action Inbox)
  - `src/app/vehicle-fitment/page.tsx` (Vehicle Compatibility Mapping, Reverse Search)
  - `src/app/billing/page.tsx` (POS Billing Terminal, Cart, Hold Bills)
  - `src/components/PrintableInvoice.tsx` (A4/A5 Printable GST Invoice, Number-to-Words)
  - `src/app/globals.css` (Tailwind design tokens, Brand Gold #f5c518, Navy palette #0a121f)
  - `src/components/Sidebar.tsx` (7 Star Car Accessories brand insignia & navigation)
  - `public/7star-logo.png` & `public/7star-logo-invoice.png` (Brand logos)
- Product name: AutoVault (for 7 Star Car Accessories)
- Tagline / strongest claim: "The Operating System for Automotive Aftermarket Retailers."
- Key UI or visual moment to recreate:
  - Executive Command Snapshot with real numbers (Today's Sales ₹42,850, Today's Profit ₹14,200, Cash Drawer, Bank & UPI, Customer Debt).
  - ERP Action Inbox with Priority badging ([🔴 Critical] Stockout, [🟠 High] Deliveries today).
  - Vehicle Compatibility Search (Make: Hyundai, Model: Creta -> Philips LED Headlights, Sony Android Stereo, Bosch Rear Camera).
  - High-Speed POS Checkout to Official A4/A5 GST Invoice.
- Copy that must appear verbatim:
  - "7 Star Car Accessories"
  - "ERP Mission Control"
  - "Executive Command Snapshot"
  - "ERP Action Inbox"
  - "Vehicle Compatibility Mapping"
  - "POS Billing Terminal"

## Creative Direction
- Tone preset: `polished`
- Creative direction: "Sleek automotive ERP product film"
- Interpretation: Serious, confident, and meticulously styled. Dark navy glassmorphism with vivid brand gold accents. Pacing allows viewers to comfortably absorb every real metric and feature without frantic flashes.
- Angle: Automotive accessories retailers face unique fitment and multi-account cash challenges. AutoVault solves them with a unified workstation.
- Hook: "Generic ERPs weren't built for car shops. AutoVault is."
- Outro / punchline: "AutoVault — Upgrade your workshop today."
- Avoid:
  - Generic SaaS buzzwords ("streamline your workflow", "boost synergies")
  - Abstract animated filler shapes
  - Invented metrics or fictional customer claims

## Visual Identity
- Background: `#0a121f`
- Surface / Cards: `#0f1a2e` / `#14223b` with border `#1d2d47`
- Primary Accent: Brand Gold `#f5c518` (deep gold `#d4a017`)
- Text Primary: `#ffffff`
- Text Secondary: `#94a3b8`
- Success / Emerald: `#34d399`
- Display font: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif
- Body font: Inter, sans-serif
- Visual references from the project: 7 Star circular gold crest, ERP Action Inbox cards with priority pills, vehicle compatibility verified checkmarks, crisp double-bordered printable invoice.

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract:
1. Scene 1 — The Hook (0.0s – 3.8s, 3.8s) — Opening statement "Generic ERPs weren't built for car shops" transitions into the glowing AutoVault emblem and "Built for Automotive Aftermarket".
2. Scene 2 — Command Center & Action Inbox (3.8s – 9.2s, 5.4s) — Real-time Executive Command metrics (₹42,850 Sales, ₹14,200 Profit, Cash drawer, Stock health 94%) + prioritized Action Inbox alerts.
3. Scene 3 — Vehicle Fitment Engine (9.2s – 14.8s, 5.6s) — Interactive compatibility search for Hyundai Creta, showing guaranteed-fit accessories (Philips LED, Sony Stereo, Bosch Camera) with live stock.
4. Scene 4 — POS Billing to GST Invoice (14.8s – 19.5s, 4.7s) — Rapid counter checkout with customer vehicle number tracking, payment splits, and instant dual A4/A5 printable GST invoice.
5. Scene 5 — Launch Outro (19.5s – 23.0s, 3.5s) — AutoVault brand slam, 7 Star emblem, key module badges, and launch call-to-action.

## Audio
- Audio role: warm corporate bed with crisp, restrained physical UI accents
- Audio arc: Ambient tension in hook -> rhythmic drive during feature showcase -> resolute brand payoff
- Music: `assets/music/happy-beats-business-moves-vol-12-by-ende-dot-app.mp3`
- Music treatment: Plays from 0.0s to 23.0s at volume 0.32, soft fade out at 22.5s.
- Music cue guidance: Preset cues loaded from `happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.json`. 109.96 BPM.
  - Strong cues: 8.74s (Action Inbox lock), 13.11s (Fitment match lock), 17.47s (Invoice generated lock), 22.93s (Final logo payoff lock).
- Audio-reactive treatment: Subtle card border warmth and gold accent glow reacting to the music's rhythmic energy.
- SFX files planned:
  - `assets/sfx/impact/impactSoft_medium_001.ogg` (Scene 1 hook impact @ 0.2s, vol 0.75)
  - `assets/sfx/interface/drop_001.ogg` (Scene 2 stat card cascade @ 4.1s, vol 0.70)
  - `assets/sfx/interface/click_003.ogg` (Scene 3 vehicle model select @ 9.8s, vol 0.65)
  - `assets/sfx/interface/click_002.ogg` (Scene 4 invoice generate button @ 15.2s, vol 0.65)
  - `assets/sfx/impact/impactBell_heavy_000.ogg` (Scene 5 final brand payoff @ 22.2s, vol 0.85)
- SFX analysis guidance: Selected files have low high-frequency risk from Kenney library, providing crisp tactile feedback without ear fatigue.
