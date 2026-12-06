import MacroMonitorCore
import SwiftUI

struct SenateTradesView: View {
    @Bindable var store: DashboardStore
    @State private var searchText = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                GalleryCard {
                    VStack(alignment: .leading, spacing: 14) {
                        HStack {
                            EyebrowHeader(
                                eyebrow: "Delayed Public Disclosures · FMP + Senate XML",
                                title: "U.S. Senate Stock Disclosures"
                            )
                            Spacer()
                            Picker("Window", selection: Binding(
                                get: { store.selectedSenateWindow },
                                set: { window in Task { await store.reloadSenate(window: window) } }
                            )) {
                                ForEach(SenateWindow.allCases) { window in
                                    Text(window.rawValue).tag(window)
                                }
                            }
                            .pickerStyle(.segmented)
                            .frame(width: 240)
                        }

                        if let senate = store.senateTrades {
                            HStack(spacing: 12) {
                                MetricTile(label: "Eligible Purchases", value: "\(senate.overview.eligiblePurchases)")
                                MetricTile(label: "Senator Households", value: "\(senate.overview.distinctSenatorHouseholds)")
                                MetricTile(label: "Bipartisan Tickers", value: "\(senate.overview.bipartisanTickers)")
                                MetricTile(
                                    label: "Median Lag",
                                    value: senate.overview.medianDisclosureLagDays.map { "\(Int($0.rounded()))d" } ?? "—"
                                )
                            }
                        } else {
                            ProgressView("Loading Senate disclosures...")
                        }
                    }
                }

                if let senate = store.senateTrades {
                    HStack(alignment: .top, spacing: 16) {
                        partyCard(title: "Popular · Democratic", rows: senate.popularByParty["Democratic"] ?? [], tint: GalleryPalette.accent)
                        partyCard(title: "Popular · Republican", rows: senate.popularByParty["Republican"] ?? [], tint: GalleryPalette.danger)
                    }

                    GalleryCard {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack {
                                EyebrowHeader(
                                    eyebrow: "Normalized Activity",
                                    title: "Recent Disclosures"
                                )
                                Spacer()
                                TextField("Filter ticker or senator", text: $searchText)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(width: 220)
                            }

                            let filtered = searchText.trimmingCharacters(in: .whitespaces).isEmpty
                                ? senate.transactions
                                : senate.transactions.filter { tx in
                                    let q = searchText.lowercased()
                                    return tx.senatorName.lowercased().contains(q)
                                        || (tx.canonicalTicker ?? tx.tickerAtTrade ?? "").lowercased().contains(q)
                                        || tx.assetName.lowercased().contains(q)
                                }

                            ForEach(filtered.prefix(30)) { tx in
                                HStack(alignment: .center, spacing: 12) {
                                    Text(tx.canonicalTicker ?? tx.tickerAtTrade ?? "—")
                                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                                        .frame(width: 62, alignment: .leading)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(tx.senatorName) (\(tx.partyAtTrade)) · \(tx.owner)")
                                            .font(.subheadline.weight(.medium))
                                        Text("\(tx.assetName) · \(tx.transactionType)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                    }
                                    Spacer()
                                    VStack(alignment: .trailing, spacing: 2) {
                                        Text(tx.amountRange.display)
                                            .font(.system(size: 11.5, weight: .medium, design: .monospaced))
                                        Text("Trade \(tx.transactionDate) · Filed \(tx.disclosureDate)")
                                            .font(.system(size: 10, design: .monospaced))
                                            .foregroundStyle(.secondary)
                                    }
                                    if let urlStr = tx.filingUrl, let url = URL(string: urlStr) {
                                        Link("Filing ↗", destination: url)
                                            .font(.caption)
                                    }
                                }
                                .padding(.vertical, 4)
                                Divider()
                            }
                        }
                    }
                }
            }
            .padding(22)
        }
        .background(GalleryPalette.canvas)
    }

    private func partyCard(title: String, rows: [SenatePartyRankRow], tint: Color) -> some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                Text(title.uppercased())
                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                    .foregroundStyle(tint)
                if rows.isEmpty {
                    Text("No eligible direct-equity purchases in this window.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(rows.prefix(8)) { row in
                        HStack {
                            Text(row.ticker)
                                .font(.system(size: 12.5, weight: .bold, design: .monospaced))
                                .frame(width: 56, alignment: .leading)
                            Text(row.company)
                                .font(.caption)
                                .lineLimit(1)
                            Spacer()
                            Text("\(row.distinctBuyers) buyer · \(row.purchaseEvents) evt")
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(.secondary)
                        }
                        if row.id != rows.prefix(8).last?.id {
                            Divider()
                        }
                    }
                }
            }
        }
    }
}
