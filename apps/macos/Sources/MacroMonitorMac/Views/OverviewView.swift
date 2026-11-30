import Charts
import MacroMonitorCore
import SwiftUI

struct OverviewView: View {
    @Bindable var store: DashboardStore
    @State private var showDetailedInsight = false

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let error = store.connectionError {
                    connectionBanner(error)
                }

                heroCompositeCard
                scorecardAndDeltaRow
                aiInsightCard
                marketNewsCard
                marketSnapshotCard
                nfciAndPrimeBookRow
                fundFlowsAndRevisionsRow
                economicCalendarCard
            }
            .padding(22)
        }
        .background(GalleryPalette.canvas)
    }

    private func connectionBanner(_ message: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "exclamationmark.triangle.fill")
                .foregroundStyle(GalleryPalette.danger)
            VStack(alignment: .leading, spacing: 2) {
                Text("Backend Connection Issue")
                    .font(.subheadline.weight(.semibold))
                Text(message)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Button("Settings") {
                store.selectedSection = .settings
            }
            Button("Retry") {
                Task { await store.refreshAll() }
            }
            .buttonStyle(.borderedProminent)
        }
        .padding(14)
        .background(GalleryPalette.danger.opacity(0.09))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(GalleryPalette.danger.opacity(0.3), lineWidth: 1)
        )
    }

    private var heroCompositeCard: some View {
        GalleryCard {
            HStack(alignment: .center, spacing: 24) {
                VStack(alignment: .leading, spacing: 8) {
                    EyebrowHeader(
                        eyebrow: "macro-risk-v2-alpha · 9 pillars",
                        title: "U.S. Equity Macro Regime"
                    )
                    if let risk = store.riskScore {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(risk.score.map(String.init) ?? "—")
                                .font(.system(size: 52, weight: .bold, design: .monospaced))
                                .monospacedDigit()
                                .foregroundStyle(GalleryPalette.colorForScore(risk.score))
                            Text("/ 100")
                                .font(.system(size: 16, design: .monospaced))
                                .foregroundStyle(.secondary)
                            StatusPill(
                                text: L10n.zoneLabel(risk.zone, language: lang),
                                color: GalleryPalette.colorForScore(risk.score)
                            )
                        }
                        HStack(spacing: 14) {
                            Text("Coverage: \(risk.coverage)%")
                            if let base = risk.weeklyBaseline, let cur = risk.score, let prior = base.score {
                                Text("WoW: \(L10n.signedDelta(cur - prior)) vs \(base.weekEndDate)")
                            }
                            if let updated = store.lastUpdated {
                                Text("Synced \(updated.formatted(date: .omitted, time: .shortened))")
                            }
                        }
                        .font(.system(size: 11.5, design: .monospaced))
                        .foregroundStyle(.secondary)
                    } else {
                        ProgressView("Fetching composite macro model...")
                    }
                }
                Spacer()
                if let risk = store.riskScore, let score = risk.score {
                    Gauge(value: Double(score), in: 0...100) {
                        Text("Score")
                    } currentValueLabel: {
                        Text("\(score)")
                            .font(.system(size: 18, weight: .bold, design: .monospaced))
                    }
                    .gaugeStyle(.accessoryCircular)
                    .tint(GalleryPalette.colorForScore(score))
                    .scaleEffect(1.45)
                    .padding(.trailing, 14)
                }
            }
        }
    }

    private var scorecardAndDeltaRow: some View {
        HStack(alignment: .top, spacing: 16) {
            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        EyebrowHeader(eyebrow: "9 live pillars", title: "Weekly Scorecard")
                        Spacer()
                        Button("All Indicators") {
                            store.selectedSection = .indicators
                        }
                        .buttonStyle(.link)
                    }

                    if let components = store.riskScore?.components {
                        ForEach(components) { pillar in
                            HStack(spacing: 12) {
                                Circle()
                                    .fill(GalleryPalette.colorForScore(pillar.score))
                                    .frame(width: 8, height: 8)
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack(spacing: 6) {
                                        Text(L10n.pillarName(pillar.id, language: lang))
                                            .font(.subheadline.weight(.medium))
                                        if pillar.isAlphaProxy {
                                            Text("PROXY")
                                                .font(.system(size: 9, weight: .semibold, design: .monospaced))
                                                .padding(.horizontal, 5)
                                                .padding(.vertical, 1)
                                                .background(GalleryPalette.recessed)
                                                .clipShape(Capsule())
                                        }
                                    }
                                    if let rationale = pillar.rationale {
                                        Text(rationale)
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                    }
                                }
                                Spacer()
                                Text("\(Int(pillar.weight))%")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(.secondary)
                                StatusPill(
                                    text: pillar.score.map(String.init) ?? "—",
                                    color: GalleryPalette.colorForScore(pillar.score)
                                )
                            }
                            .padding(.vertical, 5)
                            if pillar.id != components.last?.id {
                                Divider()
                            }
                        }
                    } else {
                        Text("Waiting for pillar scores...")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth: .infinity)

            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    EyebrowHeader(
                        eyebrow: "Weekly Delta",
                        title: "What Changed",
                        subtitle: store.riskScore?.weeklyBaseline.map { "Baseline: \($0.weekEndDate)" }
                    )

                    if let risk = store.riskScore, let baseline = risk.weeklyBaseline {
                        ForEach(risk.components) { pillar in
                            let prior = baseline.pillarScore(for: pillar.id)
                            let delta: Int? = (pillar.score != nil && prior != nil) ? (pillar.score! - prior!) : nil
                            HStack {
                                Circle()
                                    .fill(GalleryPalette.colorForDelta(delta))
                                    .frame(width: 7, height: 7)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(L10n.pillarName(pillar.id, language: lang))
                                        .font(.subheadline.weight(.medium))
                                    Text("\(prior.map(String.init) ?? "—") → \(pillar.score.map(String.init) ?? "—")")
                                        .font(.system(size: 10.5, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                StatusPill(
                                    text: delta.map(L10n.signedDelta) ?? "—",
                                    color: GalleryPalette.colorForDelta(delta)
                                )
                            }
                            .padding(.vertical, 5)
                            if pillar.id != risk.components.last?.id {
                                Divider()
                            }
                        }
                    } else {
                        Text("Prior-week baseline unavailable.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .frame(width: 340)
        }
    }

    private var aiInsightCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top) {
                    EyebrowHeader(
                        eyebrow: "Gemini · 6h Redis Cache",
                        title: "AI Market Insight"
                    )
                    Spacer()
                    Button {
                        Task { await store.triggerGeminiInsight() }
                    } label: {
                        if store.isGeneratingInsight {
                            ProgressView().controlSize(.small)
                        } else {
                            Label("Generate with Gemini", systemImage: "sparkles")
                        }
                    }
                    .disabled(store.isGeneratingInsight)
                }

                if let insightError = store.insightError {
                    Text(insightError)
                        .font(.caption)
                        .foregroundStyle(GalleryPalette.danger)
                }

                if let payload = store.marketInsight {
                    let content = payload.insight.localizedContent(for: lang)
                    Text(content.brief)
                        .font(.body)
                        .fixedSize(horizontal: false, vertical: true)

                    HStack(spacing: 12) {
                        Text("Model: \(payload.insight.model)")
                        Text("Cache: \(payload.cache.status ?? "hit")")
                        if let exp = payload.cache.expiresAt {
                            Text("Next refresh: \(exp.prefix(16).replacingOccurrences(of: "T", with: " ")) UTC")
                        }
                        Spacer()
                        Button(showDetailedInsight ? "Hide detailed analysis" : "Read detailed analysis") {
                            withAnimation(.easeInOut(duration: 0.2)) {
                                showDetailedInsight.toggle()
                            }
                        }
                        .buttonStyle(.link)
                    }
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundStyle(.secondary)

                    if showDetailedInsight {
                        Divider()
                        VStack(alignment: .leading, spacing: 10) {
                            Text(content.detailed.headline)
                                .font(.headline)
                            Text(content.detailed.overview)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)

                            bulletSection("Key Signals", items: content.detailed.keySignals, color: GalleryPalette.accent)
                            bulletSection("Risks", items: content.detailed.risks, color: GalleryPalette.danger)
                            bulletSection("Watch Next", items: content.detailed.watchNext, color: GalleryPalette.positive)
                        }
                    }
                } else {
                    Text("No AI insight loaded yet.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
    }

    private func bulletSection(_ title: String, items: [String], color: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title.uppercased())
                .font(.system(size: 10, weight: .semibold, design: .monospaced))
                .foregroundStyle(color)
            ForEach(items, id: \.self) { line in
                HStack(alignment: .top, spacing: 6) {
                    Text("•").foregroundStyle(color)
                    Text(line).font(.subheadline)
                }
            }
        }
    }

    private var marketNewsCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    EyebrowHeader(
                        eyebrow: "Gemini Google Search · 6h Cache",
                        title: "Market News"
                    )
                    Spacer()
                    if let items = store.marketNews?.feed.items {
                        let categories = ["All"] + Array(Set(items.map(\.category))).sorted()
                        HStack(spacing: 6) {
                            ForEach(categories, id: \.self) { category in
                                Button(category) {
                                    store.selectedNewsCategory = category
                                }
                                .buttonStyle(.bordered)
                                .tint(store.selectedNewsCategory == category ? GalleryPalette.accent : .secondary)
                                .controlSize(.small)
                            }
                        }
                    }
                }

                if let items = store.marketNews?.feed.items {
                    let filtered = store.selectedNewsCategory == "All"
                        ? items
                        : items.filter { $0.category == store.selectedNewsCategory }
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(filtered) { item in
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    StatusPill(text: item.localizedCategory(for: lang), color: GalleryPalette.accent)
                                    Spacer()
                                    Text(item.source)
                                        .font(.system(size: 10.5, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                }
                                Text(item.localizedHeadline(for: lang))
                                    .font(.subheadline.weight(.semibold))
                                    .lineLimit(2)
                                Text(item.localizedSummary(for: lang))
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(3)
                                Spacer(minLength: 4)
                                HStack {
                                    Text(item.publishedAt.prefix(16).replacingOccurrences(of: "T", with: " "))
                                        .font(.system(size: 10, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                    Spacer()
                                    if let url = URL(string: item.url) {
                                        Link("Open source ↗", destination: url)
                                            .font(.caption.weight(.medium))
                                    }
                                }
                            }
                            .padding(12)
                            .frame(maxWidth: .infinity, minHeight: 130, alignment: .topLeading)
                            .background(GalleryPalette.recessed)
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(GalleryPalette.border, lineWidth: 1)
                            )
                        }
                    }
                } else {
                    Text("Market news loading or unavailable.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
    }

    private var marketSnapshotCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                EyebrowHeader(eyebrow: "Cross-Asset Context", title: "Market Snapshot")
                if let markets = store.marketSnapshot?.markets {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(markets) { item in
                            let toneColor: Color = {
                                switch item.tone {
                                case "positive": return GalleryPalette.positive
                                case "negative": return GalleryPalette.danger
                                default: return .primary
                                }
                            }()
                            MetricTile(
                                label: "\(item.name) · \(item.symbol)",
                                value: item.displayValue,
                                detail: [item.displayMove, item.provider].compactMap { $0 }.joined(separator: " · "),
                                tint: toneColor
                            )
                        }
                    }
                } else {
                    Text("Snapshot unavailable.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
    }

    private var nfciAndPrimeBookRow: some View {
        HStack(alignment: .top, spacing: 16) {
            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        EyebrowHeader(eyebrow: "Chicago Fed · FRED", title: "NFCI — YTD")
                        Spacer()
                        Picker("Year", selection: Binding(
                            get: { store.selectedNfciYear },
                            set: { newYear in Task { await store.reloadNfci(year: newYear) } }
                        )) {
                            let currentYear = Calendar.current.component(.year, from: Date())
                            ForEach((currentYear - 4)...currentYear, id: \.self) { yr in
                                Text(String(yr)).tag(yr)
                            }
                        }
                        .frame(width: 90)
                    }

                    if let nfci = store.nfci, !nfci.points.isEmpty {
                        HStack(spacing: 10) {
                            MetricTile(
                                label: "Latest",
                                value: nfci.statistics?.latest.map { String(format: "%.2f", $0.value) } ?? "—",
                                detail: nfci.observationDate
                            )
                            MetricTile(
                                label: "4W Change",
                                value: nfci.statistics?.fourWeekChange.map { String(format: "%+.2f", $0) } ?? "—",
                                detail: nfci.statistics?.direction?.capitalized
                            )
                        }
                        Chart {
                            RuleMark(y: .value("Neutral", 0))
                                .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                                .foregroundStyle(.secondary)
                            ForEach(nfci.points) { pt in
                                LineMark(
                                    x: .value("Date", pt.date),
                                    y: .value("NFCI", pt.value)
                                )
                                .foregroundStyle(GalleryPalette.accent)
                                .interpolationMethod(.catmullRom)
                            }
                        }
                        .chartXAxis(.hidden)
                        .frame(height: 150)
                    } else {
                        Text("NFCI observations unavailable.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }

            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    EyebrowHeader(
                        eyebrow: "OFR · SEC Form PF",
                        title: "Hedge-Fund Positioning"
                    )
                    if let pb = store.primeBook, let metrics = pb.metrics {
                        HStack(spacing: 10) {
                            MetricTile(
                                label: "Gross / NAV",
                                value: metrics.grossLeverage?.value.map { String(format: "%.2fx", $0) } ?? "—"
                            )
                            MetricTile(
                                label: "Net / NAV",
                                value: metrics.netLeverage?.value.map { String(format: "%.2fx", $0) } ?? "—"
                            )
                            MetricTile(
                                label: "Long / Short",
                                value: metrics.longShortRatio?.value.map { String(format: "%.2fx", $0) } ?? "—"
                            )
                        }
                        Chart(pb.points) { pt in
                            if let gross = pt.grossLeverage {
                                LineMark(x: .value("Date", pt.date), y: .value("Gross", gross))
                                    .foregroundStyle(GalleryPalette.positive)
                            }
                            if let net = pt.netLeverage {
                                LineMark(x: .value("Date", pt.date), y: .value("Net", net))
                                    .foregroundStyle(GalleryPalette.warning)
                            }
                        }
                        .chartXAxis(.hidden)
                        .frame(height: 150)
                    } else {
                        Text("Form PF positioning unavailable.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
        }
    }

    private var fundFlowsAndRevisionsRow: some View {
        HStack(alignment: .top, spacing: 16) {
            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    EyebrowHeader(eyebrow: "ICI Weekly · USD Millions", title: "Weekly Fund Flows")
                    if let weeks = store.fundFlows?.weeks, let latest = weeks.last {
                        HStack(spacing: 10) {
                            MetricTile(
                                label: "Domestic Eq",
                                value: latest.domestic.map { String(format: "%+.0f", $0) } ?? "—",
                                tint: (latest.domestic ?? 0) >= 0 ? GalleryPalette.positive : GalleryPalette.danger
                            )
                            MetricTile(
                                label: "World Eq",
                                value: latest.world.map { String(format: "%+.0f", $0) } ?? "—"
                            )
                            MetricTile(
                                label: "Bonds",
                                value: latest.bonds.map { String(format: "%+.0f", $0) } ?? "—"
                            )
                        }
                        Chart(weeks.suffix(8)) { w in
                            if let domestic = w.domestic {
                                BarMark(
                                    x: .value("Week", String(w.weekEnding.suffix(5))),
                                    y: .value("Domestic", domestic)
                                )
                                .foregroundStyle(domestic >= 0 ? GalleryPalette.positive : GalleryPalette.danger)
                            }
                        }
                        .frame(height: 130)
                    } else {
                        Text("ICI fund flows unavailable.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }

            GalleryCard {
                VStack(alignment: .leading, spacing: 12) {
                    EyebrowHeader(eyebrow: "FRED Vintages", title: "Releases & Revisions")
                    if let series = store.releaseRevisions?.series, !series.isEmpty {
                        ForEach(series) { item in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(item.label)
                                        .font(.subheadline.weight(.semibold))
                                    Text(item.seriesId)
                                        .font(.system(size: 10.5, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                    Spacer()
                                    if let latest = item.latest {
                                        Text(String(format: "%.2f", latest.value))
                                            .font(.system(size: 14, weight: .bold, design: .monospaced))
                                    }
                                }
                                if let rev = item.revision, let obs = item.revisionObservationDate {
                                    Text("Prior \(obs) revision: \(String(format: "%+.2f", rev)) (\(item.unit))")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(GalleryPalette.recessed)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                    } else {
                        Text("FRED release revisions unavailable.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
        }
    }

    private var economicCalendarCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                EyebrowHeader(
                    eyebrow: "FRED Release Schedule",
                    title: "Upcoming Economic Releases"
                )
                if let events = store.economicCalendar?.events, !events.isEmpty {
                    ForEach(events) { event in
                        HStack {
                            Text(event.date)
                                .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                                .frame(width: 96, alignment: .leading)
                            Text(event.name)
                                .font(.subheadline)
                            Spacer()
                            StatusPill(
                                text: event.importance.uppercased(),
                                color: event.importance == "high" ? GalleryPalette.danger : GalleryPalette.warning
                            )
                        }
                        if event.id != events.last?.id {
                            Divider()
                        }
                    }
                } else {
                    Text("No upcoming releases available.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
    }
}
