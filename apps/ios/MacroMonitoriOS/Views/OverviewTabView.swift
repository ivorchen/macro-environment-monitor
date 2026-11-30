import Charts
import MacroMonitorKit
import SwiftUI

struct OverviewTabView: View {
    @Bindable var store: DashboardStore
    let onOpenSettings: () -> Void
    @State private var showDetailedInsight = false

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let error = store.connectionError {
                        connectionBanner(error)
                    }

                    compositeCard
                    scorecardWithWeeklyDeltaCard
                    aiInsightCard
                    marketNewsCard
                    marketSnapshotCard
                    nfciCard
                    primeBookCard
                    fundFlowsCard
                    revisionsCard
                    calendarCard
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(GalleryPalette.canvas)
            .refreshable {
                await store.refreshAll()
            }
            .navigationTitle(L10n.navTitle("overview", language: lang))
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    MonogramMark(size: 26)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await store.refreshAll() }
                    } label: {
                        if store.isRefreshing {
                            ProgressView()
                        } else {
                            Image(systemName: "arrow.clockwise")
                        }
                    }
                }
            }
        }
    }

    private func connectionBanner(_ message: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Backend Connection Issue", systemImage: "exclamationmark.triangle.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(GalleryPalette.danger)
            Text(message)
                .font(.caption)
                .foregroundStyle(.secondary)
            HStack {
                Button("Configure Server", action: onOpenSettings)
                    .buttonStyle(.bordered)
                Button("Retry") {
                    Task { await store.refreshAll() }
                }
                .buttonStyle(.borderedProminent)
            }
            .controlSize(.small)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(GalleryPalette.danger.opacity(0.09))
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var compositeCard: some View {
        GalleryCard {
            HStack(alignment: .center, spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    EyebrowHeader(eyebrow: "macro-risk-v2-alpha", title: "U.S. Equity Regime")
                    if let risk = store.riskScore {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(risk.score.map(String.init) ?? "—")
                                .font(.system(size: 42, weight: .bold, design: .monospaced))
                                .foregroundStyle(GalleryPalette.colorForScore(risk.score))
                            Text("/ 100")
                                .font(.system(size: 14, design: .monospaced))
                                .foregroundStyle(.secondary)
                        }
                        HStack(spacing: 8) {
                            StatusPill(
                                text: L10n.zoneLabel(risk.zone, language: lang),
                                color: GalleryPalette.colorForScore(risk.score)
                            )
                            Text("Coverage \(risk.coverage)%")
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(.secondary)
                        }
                    } else {
                        ProgressView()
                    }
                }
                Spacer()
                if let score = store.riskScore?.score {
                    Gauge(value: Double(score), in: 0...100) {
                        Text("Score")
                    } currentValueLabel: {
                        Text("\(score)")
                            .font(.system(size: 16, weight: .bold, design: .monospaced))
                    }
                    .gaugeStyle(.accessoryCircular)
                    .tint(GalleryPalette.colorForScore(score))
                    .scaleEffect(1.25)
                    .padding(.trailing, 8)
                }
            }
        }
    }

    private var scorecardWithWeeklyDeltaCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(
                    eyebrow: "9 Live Pillars · Weekly Delta",
                    title: "Weekly Scorecard",
                    subtitle: store.riskScore?.weeklyBaseline.map { "Baseline: \($0.weekEndDate)" }
                )

                if let risk = store.riskScore {
                    ForEach(risk.components) { pillar in
                        let prior = risk.weeklyBaseline?.pillarScore(for: pillar.id)
                        let delta: Int? = (pillar.score != nil && prior != nil) ? (pillar.score! - prior!) : nil
                        HStack(spacing: 10) {
                            Circle()
                                .fill(GalleryPalette.colorForScore(pillar.score))
                                .frame(width: 8, height: 8)
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 5) {
                                    Text(L10n.pillarName(pillar.id, language: lang))
                                        .font(.subheadline.weight(.medium))
                                    if pillar.isAlphaProxy {
                                        Text("PROXY")
                                            .font(.system(size: 8.5, weight: .semibold, design: .monospaced))
                                            .padding(.horizontal, 4)
                                            .padding(.vertical, 1)
                                            .background(GalleryPalette.recessed)
                                            .clipShape(Capsule())
                                    }
                                }
                                Text("\(prior.map(String.init) ?? "—") → \(pillar.score.map(String.init) ?? "—") · \(Int(pillar.weight))%")
                                    .font(.system(size: 10.5, design: .monospaced))
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            StatusPill(
                                text: pillar.score.map(String.init) ?? "—",
                                color: GalleryPalette.colorForScore(pillar.score)
                            )
                            StatusPill(
                                text: delta.map(L10n.signedDelta) ?? "—",
                                color: GalleryPalette.colorForDelta(delta)
                            )
                        }
                        .padding(.vertical, 3)
                        if pillar.id != risk.components.last?.id {
                            Divider()
                        }
                    }
                }
            }
        }
    }

    private var aiInsightCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    EyebrowHeader(eyebrow: "Gemini · 6h Cache", title: "AI Market Insight")
                    Spacer()
                    Button {
                        Task { await store.triggerGeminiInsight() }
                    } label: {
                        if store.isGeneratingInsight {
                            ProgressView()
                        } else {
                            Image(systemName: "sparkles")
                        }
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                    .disabled(store.isGeneratingInsight)
                }

                if let err = store.insightError {
                    Text(err).font(.caption).foregroundStyle(GalleryPalette.danger)
                }

                if let payload = store.marketInsight {
                    let content = payload.insight.localizedContent(for: lang)
                    Text(content.brief)
                        .font(.subheadline)
                    HStack {
                        Text("\(payload.insight.model) · \(payload.cache.status ?? "hit")")
                            .font(.system(size: 10.5, design: .monospaced))
                            .foregroundStyle(.secondary)
                        Spacer()
                        Button(showDetailedInsight ? "Hide details" : "Read details") {
                            withAnimation { showDetailedInsight.toggle() }
                        }
                        .font(.caption.weight(.semibold))
                    }
                    if showDetailedInsight {
                        Divider()
                        Text(content.detailed.headline).font(.headline)
                        Text(content.detailed.overview).font(.caption).foregroundStyle(.secondary)
                        bulletGroup("Key Signals", items: content.detailed.keySignals, color: GalleryPalette.accent)
                        bulletGroup("Risks", items: content.detailed.risks, color: GalleryPalette.danger)
                        bulletGroup("Watch Next", items: content.detailed.watchNext, color: GalleryPalette.positive)
                    }
                } else {
                    Text("No AI insight loaded.").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }

    private func bulletGroup(_ title: String, items: [String], color: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title.uppercased())
                .font(.system(size: 9.5, weight: .semibold, design: .monospaced))
                .foregroundStyle(color)
            ForEach(items, id: \.self) { line in
                Text("• \(line)").font(.caption)
            }
        }
    }

    private var marketNewsCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "Gemini Google Search · 6h Cache", title: "Market News")
                if let items = store.marketNews?.feed.items {
                    let categories = ["All"] + Array(Set(items.map(\.category))).sorted()
                    ScrollView(.horizontal, showsIndicators: false) {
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

                    let filtered = store.selectedNewsCategory == "All"
                        ? items
                        : items.filter { $0.category == store.selectedNewsCategory }

                    ForEach(filtered) { item in
                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                StatusPill(text: item.localizedCategory(for: lang), color: GalleryPalette.accent)
                                Spacer()
                                Text(item.source)
                                    .font(.system(size: 10, design: .monospaced))
                                    .foregroundStyle(.secondary)
                            }
                            Text(item.localizedHeadline(for: lang))
                                .font(.subheadline.weight(.semibold))
                            Text(item.localizedSummary(for: lang))
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            if let url = URL(string: item.url) {
                                Link("Open source ↗", destination: url)
                                    .font(.caption.weight(.medium))
                            }
                        }
                        .padding(11)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(GalleryPalette.recessed)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                } else {
                    Text("Market news unavailable.").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }

    private var marketSnapshotCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "Cross-Asset Context", title: "Market Snapshot")
                if let markets = store.marketSnapshot?.markets {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(markets) { item in
                            let tone: Color = item.tone == "positive"
                                ? GalleryPalette.positive
                                : (item.tone == "negative" ? GalleryPalette.danger : .primary)
                            MetricTile(
                                label: item.symbol,
                                value: item.displayValue,
                                detail: item.displayMove ?? item.name,
                                tint: tone
                            )
                        }
                    }
                }
            }
        }
    }

    private var nfciCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "Chicago Fed · FRED", title: "NFCI — YTD")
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
                        RuleMark(y: .value("Zero", 0))
                            .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                            .foregroundStyle(.secondary)
                        ForEach(nfci.points) { pt in
                            LineMark(x: .value("Date", pt.date), y: .value("NFCI", pt.value))
                                .foregroundStyle(GalleryPalette.accent)
                                .interpolationMethod(.catmullRom)
                        }
                    }
                    .chartXAxis(.hidden)
                    .frame(height: 140)
                }
            }
        }
    }

    private var primeBookCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "OFR · SEC Form PF", title: "Hedge-Fund Positioning")
                if let metrics = store.primeBook?.metrics {
                    HStack(spacing: 8) {
                        MetricTile(label: "Gross", value: metrics.grossLeverage?.value.map { String(format: "%.2fx", $0) } ?? "—")
                        MetricTile(label: "Net", value: metrics.netLeverage?.value.map { String(format: "%.2fx", $0) } ?? "—")
                        MetricTile(label: "L/S", value: metrics.longShortRatio?.value.map { String(format: "%.2fx", $0) } ?? "—")
                    }
                }
            }
        }
    }

    private var fundFlowsCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "ICI Weekly · USD Millions", title: "Weekly Fund Flows")
                if let weeks = store.fundFlows?.weeks, let latest = weeks.last {
                    HStack(spacing: 8) {
                        MetricTile(
                            label: "Domestic",
                            value: latest.domestic.map { String(format: "%+.0f", $0) } ?? "—",
                            tint: (latest.domestic ?? 0) >= 0 ? GalleryPalette.positive : GalleryPalette.danger
                        )
                        MetricTile(label: "World", value: latest.world.map { String(format: "%+.0f", $0) } ?? "—")
                        MetricTile(label: "Bonds", value: latest.bonds.map { String(format: "%+.0f", $0) } ?? "—")
                    }
                    Chart(weeks.suffix(6)) { week in
                        if let domestic = week.domestic {
                            BarMark(x: .value("Week", String(week.weekEnding.suffix(5))), y: .value("Domestic", domestic))
                                .foregroundStyle(domestic >= 0 ? GalleryPalette.positive : GalleryPalette.danger)
                        }
                    }
                    .frame(height: 110)
                }
            }
        }
    }

    private var revisionsCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "FRED Vintages", title: "Releases & Revisions")
                if let series = store.releaseRevisions?.series {
                    ForEach(series) { item in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(item.label) (\(item.seriesId))")
                                    .font(.subheadline.weight(.semibold))
                                if let rev = item.revision, let obs = item.revisionObservationDate {
                                    Text("Prior \(obs): \(String(format: "%+.2f", rev))")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            if let latest = item.latest {
                                Text(String(format: "%.2f", latest.value))
                                    .font(.system(size: 15, weight: .bold, design: .monospaced))
                            }
                        }
                        .padding(10)
                        .background(GalleryPalette.recessed)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
            }
        }
    }

    private var calendarCard: some View {
        GalleryCard {
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(eyebrow: "FRED Schedule", title: "Upcoming Releases")
                if let events = store.economicCalendar?.events, !events.isEmpty {
                    ForEach(events) { event in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(event.name).font(.subheadline)
                                Text(event.date)
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(.secondary)
                            }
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
                }
            }
        }
    }
}
