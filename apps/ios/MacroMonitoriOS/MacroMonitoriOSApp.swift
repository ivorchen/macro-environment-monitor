import SwiftUI

@main
struct MacroMonitoriOSApp: App {
    @State private var store = DashboardStore()

    var body: some Scene {
        WindowGroup {
            ContentView(store: store)
                .preferredColorScheme(store.preferredColorScheme)
                .task {
                    await store.refreshAll()
                }
        }
    }
}
