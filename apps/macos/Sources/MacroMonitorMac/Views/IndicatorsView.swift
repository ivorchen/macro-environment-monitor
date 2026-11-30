import MacroMonitorCore
import SwiftUI

struct IndicatorsView: View {
    @Bindable var store: DashboardStore
    @State private var selectedPillar: String = "all"

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                GalleryCard {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            EyebrowHeader(
                                eyebrow: "Attributed Source Pipeline",
                                title: "Latest Source Readings"
                            )
                            Spacer()
                            if let summary = store.indicators?.summary {
                                HStack(spacing: 8) {
                                    StatusPill(text: "\(summary.fresh) fresh", color: GalleryPalette.positive)
                                    StatusPill(text: "\(summary.stale) stale", color: summary.stale > 0 ? GalleryPalette.warning : .secondary)
                                    StatusPill(text: "\(summary.unavailable) unavailable", color: summary.unavailable > 0 ? GalleryPalette.danger : .secondary)
                                }
                            }
                        }

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                pillarChip("all", label: "All Pillars")
                                ForEach(TimeMachineEngine.orderedPillarIds, id: \.self) { id in
                                    pillarChip(id, label: L10n.pillarName(id, language: lang))
                                }
                            }
                        }
                    }
                }

                if let readings = store.indicators?.readings {
                    let filtered = selectedPillar == "all"
                        ? readings
                        : readings.filter { $0.pillarId == selectedPillar }
                    LazyVGrid(
                        columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())],
                        spacing: 14
                    ) {
                        ForEach(filtered) { item in
                            GalleryCard {
                                VStack(alignment: .leading, spacing: 8) {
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
                                    Text(item.indicator)
                                        .font(.headline)
                                    Text(item.displayValue)
                                        .font(.system(size: 24, weight: .bold, design: .monospaced))
                                        .monospacedDigit()
                                    if let detail = item.transformation {
                                        Text(detail)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(2)
                                    }
                                    Spacer(minLength: 4)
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
                                .frame(minHeight: 132, alignment: .topLeading)
                            }
                        }
                    }
                } else {
                    GalleryCard {
                        ProgressView("Loading indicator readings...")
                    }
                }
            }
            .padding(22)
        }
        .background(GalleryPalette.canvas)
    }

    private func pillarChip(_ id: String, label: String) -> some View {
        Button(label) {
            selectedPillar = id
        }
        .buttonStyle(.bordered)
        .tint(selectedPillar == id ? GalleryPalette.accent : .secondary)
        .controlSize(.small)
    }
}
