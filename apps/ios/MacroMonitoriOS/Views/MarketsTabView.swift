import Charts
import MacroMonitorKit
import SwiftUI

struct MarketsTabView: View {
    @Bindable var store: DashboardStore
    @State private var mode = 0
    @State private var searchText = ""

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Picker("View", selection: $mode) {
                        Text(L10n.navTitle("sectors", language: lang)).tag(0)
                        Text(L10n.navTitle("senate", language: lang)).tag(1)
                    }
                    .pickerStyle(.segmented)

                    if mode == 0 {
                        sectorsSection
                    } else {
                        senateSection
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(GalleryPalette.canvas)
            .refreshable { await store.refreshAll() }
            .navigationTitle(mode == 0 ? L10n.navTitle("sectors", language: lang) : L10n.navTitle("senate", language: lang))
        }
    }

    private var sectorsSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            GalleryCard {
                VStack(alignment: .leading, spacing: 10) {
                    EyebrowHeader(eyebrow: "sector-etf-risk-v1", title: "11 SPDR Sectors vs SPY")
                    if let sectors = store.sectors?.sectors, !sectors.isEmpty {
                        Chart(sectors) { sector in
                            BarMark(
                                x: .value("Score", sector.score ?? 0),
                                y: .value("ETF", sector.symbol)
                            )
                            .foregroundStyle(GalleryPalette.colorForScore(sector.score))
                            .cornerRadius(4)
                        }
                        .chartXScale(domain: 0...100)
                        .frame(height: 260)
                    } else {
                        ProgressView()
                    }
                }
            }

            if let sectors = store.sectors?.sectors {
                ForEach(sectors) { sector in
                    GalleryCard {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(sector.symbol)
                                    .font(.system(size: 14, weight: .bold, design: .monospaced))
                                Text(sector.name)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                                Spacer()
                                StatusPill(
                                    text: sector.score.map(String.init) ?? "—",
                                    color: GalleryPalette.colorForScore(sector.score)
                                )
                            }
                            HStack(spacing: 12) {
                                Text("1D \(L10n.formattedPercent(sector.oneDayReturn))")
                                Text("20D \(L10n.formattedPercent(sector.twentyDayReturn))")
                                Text("Rel \(L10n.formattedPercent(sector.relativeTwentyDayReturn))")
                                Text("RSI \(sector.rsi14.map { String(format: "%.0f", $0) } ?? "—")")
                            }
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(.secondary)
                        }
                    }
                }
            }
        }
    }

    private var senateSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            Picker("Window", selection: Binding(
                get: { store.selectedSenateWindow },
                set: { window in Task { await store.reloadSenate(window: window) } }
            )) {
                ForEach(SenateWindow.allCases) { window in
                    Text(window.rawValue).tag(window)
                }
            }
            .pickerStyle(.segmented)

            if let senate = store.senateTrades {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                    MetricTile(label: "Purchases", value: "\(senate.overview.eligiblePurchases)")
                    MetricTile(label: "Households", value: "\(senate.overview.distinctSenatorHouseholds)")
                    MetricTile(label: "Bipartisan", value: "\(senate.overview.bipartisanTickers)")
                    MetricTile(
                        label: "Median Lag",
                        value: senate.overview.medianDisclosureLagDays.map { "\(Int($0.rounded()))d" } ?? "—"
                    )
                }

                TextField("Filter ticker or senator", text: $searchText)
                    .textFieldStyle(.roundedBorder)

                let filtered = searchText.trimmingCharacters(in: .whitespaces).isEmpty
                    ? senate.transactions
                    : senate.transactions.filter { tx in
                        let q = searchText.lowercased()
                        return tx.senatorName.lowercased().contains(q)
                            || (tx.canonicalTicker ?? tx.tickerAtTrade ?? "").lowercased().contains(q)
                    }

                ForEach(filtered.prefix(25)) { tx in
                    GalleryCard {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(tx.canonicalTicker ?? tx.tickerAtTrade ?? "—")
                                    .font(.system(size: 13, weight: .bold, design: .monospaced))
                                Text("\(tx.senatorName) (\(tx.partyAtTrade))")
                                    .font(.subheadline.weight(.medium))
                                    .lineLimit(1)
                                Spacer()
                                Text(tx.amountRange.display)
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(.secondary)
                            }
                            Text("\(tx.owner) · \(tx.transactionType) · Trade \(tx.transactionDate) · Filed \(tx.disclosureDate)")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                            if let urlStr = tx.filingUrl, let url = URL(string: urlStr) {
                                Link("Official Filing ↗", destination: url)
                                    .font(.caption.weight(.medium))
                            }
                        }
                    }
                }
            } else {
                ProgressView("Loading Senate disclosures...")
            }
        }
    }
}
