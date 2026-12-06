import Charts
import MacroMonitorCore
import SwiftUI

struct SectorsView: View {
    @Bindable var store: DashboardStore

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                GalleryCard {
                    VStack(alignment: .leading, spacing: 12) {
                        EyebrowHeader(
                            eyebrow: "sector-etf-risk-v1 · Nasdaq ETF Closes",
                            title: "U.S. Sector Relative Strength vs SPY"
                        )
                        if let sectors = store.sectors?.sectors, !sectors.isEmpty {
                            Chart(sectors) { sector in
                                BarMark(
                                    x: .value("Score", sector.score ?? 0),
                                    y: .value("Sector", "\(sector.symbol) · \(sector.name)")
                                )
                                .foregroundStyle(GalleryPalette.colorForScore(sector.score))
                                .cornerRadius(4)
                            }
                            .chartXScale(domain: 0...100)
                            .frame(height: 300)
                        } else {
                            ProgressView("Loading 11 SPDR sectors...")
                        }
                    }
                }

                if let sectors = store.sectors?.sectors, !sectors.isEmpty {
                    GalleryCard {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text("ETF").frame(width: 60, alignment: .leading)
                                Text("Sector").frame(maxWidth: .infinity, alignment: .leading)
                                Text("Score").frame(width: 64, alignment: .trailing)
                                Text("1D").frame(width: 72, alignment: .trailing)
                                Text("20D").frame(width: 72, alignment: .trailing)
                                Text("Rel vs SPY").frame(width: 84, alignment: .trailing)
                                Text("RSI-14").frame(width: 66, alignment: .trailing)
                                Text("Vol 20D").frame(width: 76, alignment: .trailing)
                            }
                            .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
                            .foregroundStyle(.secondary)

                            Divider()

                            ForEach(sectors) { sector in
                                HStack {
                                    Text(sector.symbol)
                                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                                        .frame(width: 60, alignment: .leading)
                                    Text(sector.name)
                                        .font(.subheadline)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                    StatusPill(
                                        text: sector.score.map(String.init) ?? "—",
                                        color: GalleryPalette.colorForScore(sector.score)
                                    )
                                    .frame(width: 64, alignment: .trailing)
                                    Text(L10n.formattedPercent(sector.oneDayReturn))
                                        .foregroundStyle((sector.oneDayReturn ?? 0) >= 0 ? GalleryPalette.positive : GalleryPalette.danger)
                                        .frame(width: 72, alignment: .trailing)
                                    Text(L10n.formattedPercent(sector.twentyDayReturn))
                                        .foregroundStyle((sector.twentyDayReturn ?? 0) >= 0 ? GalleryPalette.positive : GalleryPalette.danger)
                                        .frame(width: 72, alignment: .trailing)
                                    Text(L10n.formattedPercent(sector.relativeTwentyDayReturn))
                                        .foregroundStyle((sector.relativeTwentyDayReturn ?? 0) >= 0 ? GalleryPalette.positive : GalleryPalette.danger)
                                        .frame(width: 84, alignment: .trailing)
                                    Text(sector.rsi14.map { String(format: "%.1f", $0) } ?? "—")
                                        .frame(width: 66, alignment: .trailing)
                                    Text(L10n.formattedPercent(sector.annualizedVolatility20, decimals: 1, signed: false))
                                        .frame(width: 76, alignment: .trailing)
                                }
                                .font(.system(size: 12, design: .monospaced))
                                .padding(.vertical, 4)
                                if sector.id != sectors.last?.id {
                                    Divider()
                                }
                            }
                        }
                    }
                }
            }
            .padding(22)
        }
        .background(GalleryPalette.canvas)
    }
}
