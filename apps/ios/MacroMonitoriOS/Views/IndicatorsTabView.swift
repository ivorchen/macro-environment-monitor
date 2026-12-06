import MacroMonitorKit
import SwiftUI

struct IndicatorsTabView: View {
    @Bindable var store: DashboardStore
    @State private var selectedPillar = "all"

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let summary = store.indicators?.summary {
                        HStack(spacing: 8) {
                            StatusPill(text: "\(summary.fresh) fresh", color: GalleryPalette.positive)
                            StatusPill(text: "\(summary.stale) stale", color: summary.stale > 0 ? GalleryPalette.warning : .secondary)
                            StatusPill(text: "\(summary.unavailable) unavail", color: summary.unavailable > 0 ? GalleryPalette.danger : .secondary)
                            Spacer()
                        }
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            filterChip("all", label: "All")
                            ForEach(TimeMachineEngine.orderedPillarIds, id: \.self) { id in
                                filterChip(id, label: L10n.pillarName(id, language: lang))
                            }
                        }
                    }

                    if let readings = store.indicators?.readings {
                        let filtered = selectedPillar == "all"
                            ? readings
                            : readings.filter { $0.pillarId == selectedPillar }

                        ForEach(filtered) { item in
                            GalleryCard {
                                VStack(alignment: .leading, spacing: 6) {
                                    HStack {
                                        Text(item.providerShort.uppercased())
                                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                                            .foregroundStyle(.secondary)
                                        Spacer()
                                        StatusPill(
                                            text: L10n.freshnessLabel(item.freshness, language: lang),
                                            color: GalleryPalette.colorForFreshness(item.freshness)
                                        )
                                    }
                                    HStack(alignment: .firstTextBaseline) {
                                        Text(item.indicator)
                                            .font(.headline)
                                        Spacer()
                                        Text(item.displayValue)
                                            .font(.system(size: 20, weight: .bold, design: .monospaced))
                                            .monospacedDigit()
                                    }
                                    if let detail = item.transformation {
                                        Text(detail)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    HStack {
                                        Text(item.observationDate ?? "No observation")
                                            .font(.system(size: 10.5, design: .monospaced))
                                            .foregroundStyle(.secondary)
                                        Spacer()
                                        if let urlStr = item.sourceUrl, let url = URL(string: urlStr) {
                                            Link("Source ↗", destination: url)
                                                .font(.caption.weight(.medium))
                                        }
                                    }
                                }
                            }
                        }
                    } else {
                        ProgressView("Loading indicators...")
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(GalleryPalette.canvas)
            .refreshable { await store.refreshAll() }
            .navigationTitle(L10n.navTitle("indicators", language: lang))
        }
    }

    private func filterChip(_ id: String, label: String) -> some View {
        Button(label) { selectedPillar = id }
            .buttonStyle(.bordered)
            .tint(selectedPillar == id ? GalleryPalette.accent : .secondary)
            .controlSize(.small)
    }
}
