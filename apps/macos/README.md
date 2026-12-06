# Macro Environment Monitor — macOS App

Native SwiftUI macOS client (macOS 14+) connecting to the self-contained Macro Environment Monitor Docker/Next.js backend (`http://127.0.0.1:3000` by default). No API keys or Redis credentials are stored in the desktop client.

## Features

- **Live Menu Bar Ticker (`MM <score>`)**: Always-available macOS menu bar extra displaying the live composite risk score, regime zone, top pillars, and one-click dashboard launch/refresh.
- **Native Sidebar Workspace**: Overview (Composite Gauge, 9-Pillar Weekly Scorecard + Weekly Delta, 6-hour Gemini AI Market Insight, Gemini Market News with category filters, 9-card Market Snapshot, Swift Charts NFCI YTD, OFR Form PF Positioning, ICI Weekly Fund Flows, Economic Calendar, Releases & Revisions), Indicators (`21 fresh`), Sectors (11 SPDR ETF Swift Charts ranking), Senate Trades (`30D`/`90D`/`YTD`/`1Y`), Macro Time Machine (25-year crisis scrubber, What-If Stress Lab, Top-5 Historical Analogs), and Settings (`⌘,`).
- **Gallery Monochrome Chrome**: Adaptive Light / Dark / Auto appearance and trilingual English / 简体中文 / 繁體中文 UI.

## Build, Test, and Run

Start the backend stack first from the repository root:

```bash
docker compose --env-file .env.local up -d
```

Run Swift unit tests:

```bash
cd apps/macos
swift test
```

Run the native macOS app directly:

```bash
cd apps/macos
swift run MacroMonitorMac
```

Build a standalone `.app` bundle (`apps/macos/dist/Macro Environment Monitor.app` with circular `MM` app icon):

```bash
bash apps/macos/scripts/build-app.sh
open "apps/macos/dist/Macro Environment Monitor.app"
```
