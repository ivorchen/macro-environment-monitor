import Charts
import MacroMonitorCore
import SwiftUI

struct TimeMachineView: View {
    @Bindable var store: DashboardStore
    @State private var selectedIndex: Int = 0
    @State private var hasInitializedIndex = false
    @State private var isPlaying = false
    @State private var adjustments: [String: Int] = [:]

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let history = store.timeMachine, !history.dataset.snapshots.isEmpty {
                    let snapshots = history.dataset.snapshots
                    let safeIndex = min(max(0, selectedIndex), snapshots.count - 1)
                    let current = snapshots[safeIndex]

                    scrubberCard(history: history, snapshots: snapshots, current: current, safeIndex: safeIndex)
                    whatIfCard(current: current)
                    analogsCard(history: history, current: current)
                } else {
                    GalleryCard {
                        HStack(spacing: 12) {
                            ProgressView()
                            Text("Loading 25-year Macro Time Machine archive...")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .padding(22)
        }
        .background(GalleryPalette.canvas)
        .task {
            await store.loadTimeMachineIfNeeded()
            if !hasInitializedIndex, let count = store.timeMachine?.dataset.snapshots.count, count > 0 {
                selectedIndex = count - 1
                hasInitializedIndex = true
            }
        }
        .task(id: isPlaying) {
            guard isPlaying else { return }
            while isPlaying && !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(140))
                guard let count = store.timeMachine?.dataset.snapshots.count, count > 0 else { break }
                if selectedIndex < count - 1 {
                    selectedIndex += 1
                } else {
                    isPlaying = false
                }
            }
        }
    }

    private func scrubberCard(
        history: TimeMachineHistoryResponse,
        snapshots: [WeeklyMacroSnapshot],
        current: WeeklyMacroSnapshot,
        safeIndex: Int
    ) -> some View {
        let sampled = stride(from: 0, to: snapshots.count, by: max(1, snapshots.count / 220)).map { snapshots[$0] }
        return GalleryCard {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top) {
                    EyebrowHeader(
                        eyebrow: "\(history.dataset.startDate) → \(history.dataset.endDate) · \(snapshots.count)w",
                        title: "Macro Time Machine · Crisis Replay"
                    )
                    Spacer()
                    StatusPill(
                        text: "Week \(current.weekEndDate) · \(current.score.composite.map(String.init) ?? "—")/100",
                        color: GalleryPalette.colorForScore(current.score.composite)
                    )
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(history.episodes) { episode in
                            Button(episode.localizedShortLabel(for: lang)) {
                                if let idx = snapshots.firstIndex(where: { $0.weekEndDate >= episode.focusWeekEndDate }) {
                                    selectedIndex = idx
                                }
                            }
                            .buttonStyle(.bordered)
                            .controlSize(.small)
                        }
                        Button("Latest") {
                            selectedIndex = snapshots.count - 1
                        }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.small)
                    }
                }

                Chart {
                    ForEach(sampled) { snap in
                        if let score = snap.score.composite {
                            LineMark(
                                x: .value("Week", snap.weekEndDate),
                                y: .value("Risk Score", score)
                            )
                            .foregroundStyle(GalleryPalette.accent)
                        }
                    }
                    RuleMark(x: .value("Selected", current.weekEndDate))
                        .foregroundStyle(GalleryPalette.danger)
                        .lineStyle(StrokeStyle(lineWidth: 2))
                }
                .chartXAxis(.hidden)
                .chartYScale(domain: 0...100)
                .frame(height: 190)

                HStack(spacing: 12) {
                    Button {
                        isPlaying.toggle()
                    } label: {
                        Label(isPlaying ? "Pause" : "Replay", systemImage: isPlaying ? "pause.fill" : "play.fill")
                    }
                    .buttonStyle(.borderedProminent)

                    Slider(
                        value: Binding(
                            get: { Double(safeIndex) },
                            set: { selectedIndex = Int($0.rounded()) }
                        ),
                        in: 0...Double(max(1, snapshots.count - 1))
                    )

                    Text("\(current.score.availableInputs)/\(current.score.expectedInputs) inputs")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 10) {
                    MetricTile(
                        label: "Composite",
                        value: current.score.composite.map(String.init) ?? "—",
                        detail: L10n.zoneLabel(current.score.zone, language: lang),
                        tint: GalleryPalette.colorForScore(current.score.composite)
                    )
                    MetricTile(
                        label: "S&P 500 Close",
                        value: current.marketContext.spxClose.map { String(format: "%.0f", $0) } ?? "—"
                    )
                    MetricTile(
                        label: "252D Drawdown",
                        value: L10n.formattedPercent(current.marketContext.spxDrawdownPct, decimals: 1),
                        tint: (current.marketContext.spxDrawdownPct ?? 0) < -10 ? GalleryPalette.danger : .primary
                    )
                    MetricTile(
                        label: "Fwd 12M SPX",
                        value: L10n.formattedPercent(current.marketContext.fwdReturn12mPct, decimals: 1)
                    )
                }
            }
        }
    }

    private func whatIfCard(current: WeeklyMacroSnapshot) -> some View {
        let basePillars: [String: Int?] = Dictionary(
            uniqueKeysWithValues: TimeMachineEngine.orderedPillarIds.map { ($0, current.score.pillars[$0]?.score) }
        )
        let result = TimeMachineEngine.evaluateWhatIf(baselinePillars: basePillars, adjustments: adjustments)

        return GalleryCard {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    EyebrowHeader(
                        eyebrow: "Live Stress-Test Lab",
                        title: "What-If Scenario Simulator"
                    )
                    Spacer()
                    StatusPill(
                        text: "\(result.baselineComposite) → \(result.stressedComposite) (\(L10n.signedDelta(result.compositeDelta)))",
                        color: GalleryPalette.colorForScore(result.stressedComposite)
                    )
                    Button("Reset") {
                        adjustments = [:]
                    }
                    .controlSize(.small)
                }

                HStack(spacing: 8) {
                    ForEach(ShockPreset.all) { preset in
                        Button(preset.name) {
                            adjustments = preset.pillarAdjustments
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                    ForEach(TimeMachineEngine.orderedPillarIds, id: \.self) { id in
                        let currentDelta = adjustments[id] ?? 0
                        let stressed = result.pillarScores[id]
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(L10n.pillarName(id, language: lang))
                                    .font(.caption.weight(.semibold))
                                Spacer()
                                Text("\(stressed.map(String.init) ?? "—") (\(L10n.signedDelta(currentDelta)))")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(GalleryPalette.colorForDelta(currentDelta))
                            }
                            Slider(
                                value: Binding(
                                    get: { Double(adjustments[id] ?? 0) },
                                    set: { adjustments[id] = Int($0.rounded()) }
                                ),
                                in: -40...40,
                                step: 2
                            )
                        }
                        .padding(10)
                        .background(GalleryPalette.recessed)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
            }
        }
    }

    private func analogsCard(history: TimeMachineHistoryResponse, current: WeeklyMacroSnapshot) -> some View {
        let basePillars: [String: Int?] = Dictionary(
            uniqueKeysWithValues: TimeMachineEngine.orderedPillarIds.map { ($0, current.score.pillars[$0]?.score) }
        )
        let stressed = TimeMachineEngine.evaluateWhatIf(baselinePillars: basePillars, adjustments: adjustments)
        let queryPillars: [String: Int?] = stressed.pillarScores.mapValues { Optional($0) }
        let analogs = TimeMachineEngine.findHistoricalAnalogs(
            queryPillars: queryPillars,
            snapshots: history.dataset.snapshots,
            pillarStats: history.dataset.pillarStats,
            excludeWeekEndDate: current.weekEndDate
        )

        return GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                EyebrowHeader(
                    eyebrow: "Masked RMS · ±26-Week De-Clustered",
                    title: "Top 5 Historical Analogs",
                    subtitle: "Descriptive historical context only, not a return forecast."
                )

                ForEach(analogs) { match in
                    HStack(spacing: 12) {
                        StatusPill(text: "\(match.similarityPct)% match", color: GalleryPalette.accent)
                        Text(match.snapshot.weekEndDate)
                            .font(.system(size: 12.5, weight: .semibold, design: .monospaced))
                        Text("Score \(match.snapshot.score.composite.map(String.init) ?? "—") · \(match.overlappingPillars)/9 pillars")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Spacer()
                        HStack(spacing: 14) {
                            Text("3M \(L10n.formattedPercent(match.snapshot.marketContext.fwdReturn3mPct, decimals: 1))")
                            Text("6M \(L10n.formattedPercent(match.snapshot.marketContext.fwdReturn6mPct, decimals: 1))")
                            Text("12M \(L10n.formattedPercent(match.snapshot.marketContext.fwdReturn12mPct, decimals: 1))")
                        }
                        .font(.system(size: 11.5, design: .monospaced))
                        Button("Jump") {
                            if let idx = history.dataset.snapshots.firstIndex(where: { $0.weekEndDate == match.snapshot.weekEndDate }) {
                                selectedIndex = idx
                                adjustments = [:]
                            }
                        }
                        .controlSize(.small)
                    }
                    .padding(.vertical, 4)
                    if match.id != analogs.last?.id {
                        Divider()
                    }
                }
            }
        }
    }
}
