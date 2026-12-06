import MacroMonitorCore
import SwiftUI

struct SettingsView: View {
    @Bindable var store: DashboardStore
    @State private var draftURL: String = ""
    @State private var testResult: String?
    @State private var testSucceeded: Bool?
    @State private var isTesting = false

    var body: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 16) {
                EyebrowHeader(
                    eyebrow: "Native macOS Client",
                    title: "Backend & Appearance Settings",
                    subtitle: "Connects to your Macro Environment Monitor web/Docker server. No API keys are stored in the macOS app."
                )

                VStack(alignment: .leading, spacing: 6) {
                    Text("SERVER ORIGIN URL")
                        .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.secondary)
                    HStack {
                        TextField("http://127.0.0.1:3000", text: $draftURL)
                            .textFieldStyle(.roundedBorder)
                            .font(.system(.body, design: .monospaced))
                        Button("Test") {
                            Task { await runConnectionTest() }
                        }
                        .disabled(isTesting)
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
                }

                Divider()

                HStack {
                    Text("Appearance")
                        .frame(width: 120, alignment: .leading)
                    Picker("", selection: $store.settings.appearance) {
                        ForEach(AppAppearance.allCases) { mode in
                            Text(mode.label(for: store.settings.language)).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)
                }

                HStack {
                    Text("Language")
                        .frame(width: 120, alignment: .leading)
                    Picker("", selection: $store.settings.language) {
                        ForEach(AppLanguage.allCases) { lang in
                            Text(lang.displayName).tag(lang)
                        }
                    }
                    .frame(width: 180)
                    Spacer()
                }
            }
        }
        .onAppear {
            draftURL = store.settings.serverURL
        }
    }

    private func runConnectionTest() async {
        isTesting = true
        defer { isTesting = false }
        let result = await store.testConnection(urlString: draftURL)
        switch result {
        case .success(let risk):
            testSucceeded = true
            testResult = "Connected! Composite score: \(risk.score.map(String.init) ?? "—")/100 (\(risk.methodologyVersion))."
        case .failure(let error):
            testSucceeded = false
            testResult = error.localizedDescription
        }
    }
}
