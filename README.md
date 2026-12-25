# Expiry Date Checker

A mobile-ready web application for tracking groceries, dairy, medicines, cosmetics, and pantry items — with proactive, deduplicated reminders at **7 days**, **3 days**, **1 day**, **expiry day (0d)**, and custom intervals.

## Quick Start

```bash
cd expiry-date-checker
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`). On first launch, click **Load Sample Market Items** to immediately seed 10 studio-photographed items spanning every expiry status (`expired`, `today`, `1d`, `3d`, `5d`, `7d`, `fresh`, and `consumed`).

### Optional Companion API Server
Run the zero-dependency companion REST API (saves to `server/data.json` and `server/uploads/` in dev; ships with a production Postgres schema in `server/schema.sql`):

```bash
cp .env.example .env
# Set VITE_STORAGE_MODE=api in .env, then run:
npm run server
```

Run the cron-compatible reminder evaluator manually or via crontab:

```bash
npm run cron
```

### Run Unit Tests & Build

```bash
npm test          # Vitest suite (expiry status, dedupe, custom offsets, dates, schemas, CSV/JSON)
npm run build     # TypeScript check + production Vite bundle
npm run lint      # Oxlint check
```

## Project Structure

```
expiry-date-checker/
├── .env.example
├── index.html                    # PWA meta tags + Plus Jakarta Sans & DM Mono fonts
├── public/
│   ├── manifest.json             # Installable PWA manifest
│   ├── sw.js                     # Service worker notification-click handler
│   ├── icon.svg                  # App icon
│   └── samples/                  # 10 optimized studio product thumbnails
├── server/
│   ├── index.mjs                 # Optional REST API + local uploads/ + digest & cron routes
│   ├── reminderCron.mjs          # Cron-ready deduplicated reminder evaluator
│   ├── schema.sql                # Postgres/Supabase-compatible production schema
│   └── uploads/                  # Dev media storage directory
└── src/
    ├── types/product.ts          # Domain types & constant unions
    ├── schemas/productSchema.ts  # Zod v4 schemas + image size/type validation
    ├── utils/
    │   ├── dateUtils.ts          # Timezone-safe YYYY-MM-DD math, formatting, quiet hours
    │   ├── reminderEngine.ts     # Status pills, threshold evaluation, dedupe keys, KPIs, sorting
    │   ├── imageCompressor.ts    # Client-side Canvas compression (WebP/JPEG, max 640px)
    │   └── exportImport.ts       # JSON & RFC-4180 CSV backup/import
    ├── services/
    │   ├── storageRepository.ts  # Repository interface (IndexedDB + LocalStorage fallback + REST API)
    │   ├── notificationService.ts# Browser notification permission, quiet hours, OS dedupe tags
    │   ├── ocrService.ts         # OCR date-assist placeholder hook + real printed-date regex parser
    │   ├── barcodeService.ts     # BarcodeDetector check + offline demo catalog fallback
    │   └── sampleData.ts         # Seed factory generating 10 realistic items relative to today
    ├── hooks/useExpiryApp.ts     # Central app state, reminder polling, persistence, backup flows
    ├── components/               # Header, KpiStrip, FilterBar, ProductCard, ProductModal,
    │                             # NotificationDrawer, DigestPreviewModal, SettingsView, etc.
    ├── styles/                   # tokens.css, global.css, components.css (Vanilla CSS)
    └── __tests__/                # Vitest unit tests
```

## Notes on Mocked / Stubbed Integrations

To keep the app instantly runnable with zero external API keys, the following hooks are clearly isolated and stubbed for drop-in production wiring:

- **OCR Date-Assist (`src/services/ocrService.ts`)**: `extractExpiryDateFromImage()` runs a real printed-date regex parser (`parseExpiryDateFromText`) against file metadata and otherwise returns a simulated `+5d` suggestion clearly labeled *"Demo OCR placeholder hook"*. Swap it with Tesseract.js, Google Cloud Vision, or AWS Textract.
- **Barcode Lookup (`src/services/barcodeService.ts`)**: Checks native `BarcodeDetector` support and falls back to manual entry with a 4-item demo catalog (try `8901234567890`, `8902345678901`, `8903456789012`, `8904567890123`). Wire Open Food Facts API for live lookups.
- **Email Daily Digest (`DigestPreviewModal.tsx` & `POST /api/digest/send`)**: Renders a live grouped summary (Expired / Critical / 2–3d / 4–7d) with copy-to-clipboard and a stubbed send endpoint ready for Resend, Postmark, or SMTP.
- **Background Web Push (`public/sw.js` + `src/services/notificationService.ts`)**: Uses the browser `Notification` API with quiet-hours gating and OS `tag` deduplication while open. Add a VAPID push server (`.env.example`) for closed-tab delivery.

## Verification Checklist (7d, 3d, 1d & Expired Alerts)

1. Click **Load Sample Market Items** from the empty state (or Settings).
2. Confirm the **KPI Strip** displays:
   - **Expiring Soon (≤ 7d)**: `5` (Fresh Strawberries `0d`, Organic Whole Milk `1d`, Greek Yogurt `3d`, Artisan Sourdough Loaf `5d`, Aged Cheddar Wedge `7d`).
   - **Critical (≤ 1d)**: `2` (Fresh Strawberries `0d`, Organic Whole Milk `1d`).
   - **Expired**: `2` (Baby Spinach Leaves `-1d`, Hydrating Face Serum `-4d`).
   - **Total Active**: `9` (plus `1` consumed/archived Basil Marinara Sauce).
3. Open the **Bell Icon** (Notification Center):
   - Verify unread alerts exist for Expired (`Baby Spinach Leaves`, `Hydrating Face Serum`), Today/1d (`Fresh Strawberries`, `Organic Whole Milk`), 3d (`Greek Yogurt`), and 7d (`Artisan Sourdough Loaf`, `Aged Cheddar Wedge`).
   - Click **Check Now** — confirm **zero duplicate alerts** are added.
   - Click **Mark all read** — confirm unread badge clears and persists across page refresh.
4. Test **Snooze +1d**:
   - Click **Snooze +1d** on any active card — confirm the blue `Snoozed` badge appears and reminders are paused for 24h.
5. Test **Custom Offset & Validation**:
   - Click **Add Product**, try submitting an empty name to confirm inline validation error, then add a custom offset (e.g., `10d`) and a photo to confirm client-side compression readout (`KB → KB`).
6. Test **Backup Round-Trip**:
   - Open **Settings**, export **JSON** and **CSV**, clear data, and re-import the downloaded JSON to verify full restoration.
