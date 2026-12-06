import MacroMonitorKit
import SwiftUI

struct ContentView: View {
    @Bindable var store: DashboardStore
    @State private var selectedTab = 0

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        TabView(selection: $selectedTab) {
            OverviewTabView(store: store, onOpenSettings: { selectedTab = 4 })
                .tabItem {
                    Label(L10n.navTitle("overview", language: lang), systemImage: "square.grid.2x2")
                }
                .tag(0)

            IndicatorsTabView(store: store)
                .tabItem {
                    Label(L10n.navTitle("indicators", language: lang), systemImage: "waveform.path.ecg")
                }
                .tag(1)

            MarketsTabView(store: store)
                .tabItem {
                    Label(L10n.navTitle("sectors", language: lang), systemImage: "chart.bar.xaxis")
                }
                .tag(2)

            TimeMachineTabView(store: store)
                .tabItem {
                    Label(L10n.navTitle("timeMachine", language: lang), systemImage: "clock.arrow.circlepath")
                }
                .tag(3)

            SettingsTabView(store: store)
                .tabItem {
                    Label(L10n.navTitle("settings", language: lang), systemImage: "gearshape")
                }
                .tag(4)
        }
        .tint(GalleryPalette.accent)
    }
}
