import MacroMonitorKit
import SwiftUI

struct SettingsTabView: View {
    @Bindable var store: DashboardStore
    @State private var draftURL = ""
    @State private var testResult: String?
    @State private var testSucceeded: Bool?
    @State private var isTesting = false

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        NavigationStack {
            Form {
                Section("Backend Server") {
                    TextField("http://127.0.0.1:3000", text: $draftURL)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(.system(.body, design: .monospaced))

                    HStack {
                        Button("Test Connection") {
                            Task { await runConnectionTest() }
                        }
                        .disabled(isTesting)
                        Spacer()
                        Button("Save & Sync") {
                            store.settings.serverURL = draftURL.trimmingCharacters(in: .whitespacesAndNewlines)
                            Task { await store.refreshAll() }
                        }
                        .buttonStyle(.borderedProminent)
                    }

                    if let testResult {
                        Text(testResult)
                            .font(.caption)
                            .foregroundStyle(testSucceeded == true ? GalleryPalette.positive : GalleryPalette.danger)
                    }

                    Text("Use http://127.0.0.1:3000 in iOS Simulator, or your Mac's LAN IP (http://<ip>:3000) / HTTPS origin on a physical iPhone.")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }

                Section("Appearance & Language") {
                    Picker("Appearance", selection: $store.settings.appearance) {
                        ForEach(AppAppearance.allCases) { mode in
                            Text(mode.label(for: lang)).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)

                    Picker("Language", selection: $store.settings.language) {
                        ForEach(AppLanguage.allCases) { item in
                            Text(item.displayName).tag(item)
                        }
                    }
                }
            }
            .navigationTitle(L10n.navTitle("settings", language: lang))
            .onAppear {
                draftURL = store.settings.serverURL
            }
        }
    }

    private func runConnectionTest() async {
        isTesting = true
        defer { isTesting = false }
        let result = await store.testConnection(urlString: draftURL)
        switch result {
        case .success(let risk):
            testSucceeded = true
            testResult = "Connected! Score: \(risk.score.map(String.init) ?? "—")/100 (\(risk.methodologyVersion))."
        case .failure(let error):
            testSucceeded = false
            testResult = error.localizedDescription
        }
    }
}
