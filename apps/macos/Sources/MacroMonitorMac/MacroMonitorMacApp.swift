import AppKit
import MacroMonitorCore
import SwiftUI

@main
struct MacroMonitorMacApp: App {
    @State private var store = DashboardStore()

    var body: some Scene {
        WindowGroup("Macro Environment Monitor", id: "main") {
            MainContentView(store: store)
                .frame(minWidth: 1020, minHeight: 680)
                .preferredColorScheme(store.preferredColorScheme)
                .task {
                    await store.refreshAll()
                    store.startAutoRefresh()
                }
        }
        .defaultSize(width: 1320, height: 880)
        .commands {
            CommandGroup(after: .appSettings) {
                Button("Refresh Data") {
                    Task { await store.refreshAll() }
                }
                .keyboardShortcut("r", modifiers: .command)
            }
        }

        MenuBarExtra {
            MenuBarDropdownView(store: store)
                .preferredColorScheme(store.preferredColorScheme)
        } label: {
            Text(store.menuBarTitle)
                .font(.system(.body, design: .monospaced))
        }
        .menuBarExtraStyle(.window)

        Settings {
            SettingsView(store: store)
                .frame(width: 520, height: 420)
                .preferredColorScheme(store.preferredColorScheme)
        }
    }
}

struct MainContentView: View {
    @Bindable var store: DashboardStore

    var body: some View {
        NavigationSplitView {
            List(SidebarSection.allCases, selection: $store.selectedSection) { section in
                Label(
                    L10n.navTitle(section.rawValue, language: store.settings.language),
                    systemImage: section.symbolName
                )
                .tag(section)
            }
            .listStyle(.sidebar)
            .navigationSplitViewColumnWidth(min: 200, ideal: 220, max: 250)
            .safeAreaInset(edge: .top) {
                HStack(spacing: 10) {
                    MonogramMark(size: 26)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Macro Monitor")
                            .font(.system(size: 13, weight: .semibold))
                        if let score = store.riskScore?.score {
                            Text("\(score)/100 · \(L10n.zoneLabel(store.riskScore?.zone ?? "", language: store.settings.language))")
                                .font(.system(size: 10.5, design: .monospaced))
                                .foregroundStyle(.secondary)
                        } else {
                            Text("macOS Native")
                                .font(.system(size: 10.5, design: .monospaced))
                                .foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            }
        } detail: {
            Group {
                switch store.selectedSection {
                case .overview:
                    OverviewView(store: store)
                case .indicators:
                    IndicatorsView(store: store)
                case .sectors:
                    SectorsView(store: store)
                case .senate:
                    SenateTradesView(store: store)
                case .timeMachine:
                    TimeMachineView(store: store)
                case .settings:
                    ScrollView {
                        SettingsView(store: store)
                            .padding(24)
                            .frame(maxWidth: 680, alignment: .leading)
                    }
                    .background(GalleryPalette.canvas)
                }
            }
            .toolbar {
                ToolbarItemGroup(placement: .primaryAction) {
                    if let summary = store.indicators?.summary {
                        StatusPill(
                            text: "\(summary.fresh) fresh",
                            color: summary.unavailable == 0 && summary.stale == 0
                                ? GalleryPalette.positive
                                : GalleryPalette.warning
                        )
                    }

                    Picker("Appearance", selection: $store.settings.appearance) {
                        ForEach(AppAppearance.allCases) { mode in
                            Text(mode.label(for: store.settings.language)).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 170)

                    Picker("Language", selection: $store.settings.language) {
                        ForEach(AppLanguage.allCases) { lang in
                            Text(lang.displayName).tag(lang)
                        }
                    }
                    .frame(width: 110)

                    Button {
                        Task { await store.refreshAll() }
                    } label: {
                        if store.isRefreshing {
                            ProgressView()
                                .controlSize(.small)
                        } else {
                            Image(systemName: "arrow.clockwise")
                        }
                    }
                    .help("Refresh macro data (⌘R)")
                }
            }
        }
        .background(GalleryPalette.canvas)
    }
}

struct MenuBarDropdownView: View {
    @Bindable var store: DashboardStore
    @Environment(\.openWindow) private var openWindow

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                MonogramMark(size: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Macro Environment Monitor")
                        .font(.headline)
                    Text(store.settings.serverURL)
                        .font(.system(size: 10.5, design: .monospaced))
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }

            Divider()

            if let risk = store.riskScore {
                HStack(alignment: .firstTextBaseline) {
                    Text(risk.score.map(String.init) ?? "—")
                        .font(.system(size: 34, weight: .bold, design: .monospaced))
                        .foregroundStyle(GalleryPalette.colorForScore(risk.score))
                    Text("/ 100")
                        .font(.system(size: 13, design: .monospaced))
                        .foregroundStyle(.secondary)
                    Spacer()
                    StatusPill(
                        text: L10n.zoneLabel(risk.zone, language: store.settings.language),
                        color: GalleryPalette.colorForScore(risk.score)
                    )
                }

                VStack(spacing: 5) {
                    ForEach(risk.components.prefix(5)) { item in
                        HStack {
                            Text(L10n.pillarName(item.id, language: store.settings.language))
                                .font(.caption)
                            Spacer()
                            Text(item.score.map(String.init) ?? "—")
                                .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                                .foregroundStyle(GalleryPalette.colorForScore(item.score))
                        }
                    }
                }
            } else if let error = store.connectionError {
                Text(error)
                    .font(.caption)
                    .foregroundStyle(GalleryPalette.danger)
            } else {
                ProgressView("Loading live macro data...")
                    .controlSize(.small)
            }

            Divider()

            HStack {
                Button("Open Dashboard") {
                    NSApp.activate(ignoringOtherApps: true)
                    openWindow(id: "main")
                }
                .buttonStyle(.borderedProminent)

                Button("Refresh") {
                    Task { await store.refreshAll() }
                }

                Spacer()

                Button("Quit") {
                    NSApp.terminate(nil)
                }
            }
        }
        .padding(14)
        .frame(width: 310)
    }
}
