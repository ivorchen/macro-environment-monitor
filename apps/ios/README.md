# Macro Environment Monitor — iOS App

Native SwiftUI iOS / iPadOS client (iOS 17+, Swift 6.0) connecting to the self-contained Macro Environment Monitor Docker/Next.js backend. No API keys or Redis credentials are stored on the device.

## Architecture

- **`Packages/MacroMonitorKit`**: Cross-platform Swift 6 package (`.iOS(.v17)` + `.macOS(.v14)`) holding strongly-typed API models, `MacroAPIClient` (all 14 endpoints), trilingual localization (`en`, `zh-CN`, `zh-TW`), `AppSettingsStore`, and the Time Machine What-If / masked `±26`-week NMS Analog engine. Runs `swift test` natively on macOS and links into the iOS Xcode app target.
- **`MacroMonitoriOS`**: Native iOS `TabView` + `NavigationStack` app with pull-to-refresh (`.refreshable`), **Overview** (Composite Gauge, Weekly Scorecard + Weekly Delta, 6h Gemini AI Insight & Google-Search Market News, Market Snapshot, Swift Charts NFCI YTD, Form PF, ICI Fund Flows, Releases & Revisions, Economic Calendar), **Indicators**, **Markets** (Sectors + Senate Trades), **Time Machine**, and **Settings** (server URL + live connection tester, Light/Dark/Auto, EN/zh-CN/zh-TW).
- **`Info.plist`**: Enables `NSAllowsLocalNetworking` so iOS Simulator (`http://127.0.0.1:3000`) and devices on your local Wi-Fi (`http://<Mac-LAN-IP>:3000`) connect cleanly while preserving HTTPS enforcement for external hosts.

## Running Core Tests

```bash
cd apps/ios/Packages/MacroMonitorKit
swift test
```

To verify all 14 live Docker backend endpoints against a running local container:

```bash
MACRO_LIVE_API_URL=http://127.0.0.1:3000 swift test
```

## Opening and Building in Xcode

1. Ensure Xcode 16+ and the iOS Simulator SDK are installed (if internal SSD space is low, you can install Xcode onto an external SSD via `xcodes` or the Apple Developer portal and select it with `sudo xcode-select -s "/Volumes/mac disk/Applications/Xcode.app/Contents/Developer"`).
2. Generate or open the Xcode project:

```bash
cd apps/ios
xcodegen generate   # regenerates MacroMonitoriOS.xcodeproj from project.yml if needed
open MacroMonitoriOS.xcodeproj
```

3. Select the **MacroMonitoriOS** scheme and an iPhone/iPad Simulator, then press **⌘R**.
4. In the app's **Settings** tab, point the Server URL to `http://127.0.0.1:3000` (Simulator) or your Mac's LAN IP / HTTPS URL (physical iPhone).
