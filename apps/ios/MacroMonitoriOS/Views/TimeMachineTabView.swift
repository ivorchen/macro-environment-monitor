import Charts
import MacroMonitorKit
import SwiftUI

struct TimeMachineTabView: View {
    @Bindable var store: DashboardStore
    @State private var selectedIndex = 0
    @State private var hasInitialized = false
    @State private var isPlaying = false
    @State private var adjustments: [String: Int] = [:]

    private var lang: AppLanguage { store.settings.language }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let history = store.timeMachine, !history.dataset.snapshots.isEmpty {
                        let snapshots = history.dataset.snapshots
                        let safeIndex = min(max(0, selectedIndex), snapshots.count - 1)
                        let current = snapshots[safeIndex]

                        replayCard(history: history, snapshots: snapshots, current: current, safeIndex: safeIndex)
                        whatIfCard(current: current)
                        analogsCard(history: history, current: current)
                    } else {
                        GalleryCard {
                            HStack(spacing: 12) {
                                ProgressView()
                                Text("Loading 25-year archive...")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(GalleryPalette.canvas)
            .navigationTitle(L10n.navTitle("timeMachine", language: lang))
            .task {
                await store.loadTimeMachineIfNeeded()
                if !hasInitialized, let count = store.timeMachine?.dataset.snapshots.count, count > 0 {
                    selectedIndex = count - 1
                    hasInitialized = true
                }
            }
            .task(id: isPlaying) {
                guard isPlaying else { return }
                while isPlaying && !Task.isCancelled {
                    try? await Task.sleep(for: .milliseconds(160))
                    guard let count = store.timeMachine?.dataset.snapshots.count, count > 0 else { break }
                    if selectedIndex < count - 1 {
                        selectedIndex += 1
                    } else {
                        isPlaying = false
                    }
                }
            }
        }
    }

    private func replayCard(
        history: TimeMachineHistoryResponse,
        snapshots: [WeeklyMacroSnapshot],
        current: WeeklyMacroSnapshot,
        safeIndex: Int
    ) -> some View {
        let sampled = stride(from: 0, to: snapshots.count, by: max(1, snapshots.count / 140)).map { snapshots[$0] }
        return GalleryCard {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    EyebrowHeader(eyebrow: "\(snapshots.count)w archive", title: "Crisis Replay")
                    Spacer()
                    StatusPill(
                        text: "\(current.weekEndDate) · \(current.score.composite.map(String.init) ?? "—")",
                        color: GalleryPalette.colorForScore(current.score.composite)
                    )
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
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
                            LineMark(x: .value("Week", snap.weekEndDate), y: .value("Score", score))
                                .foregroundStyle(GalleryPalette.accent)
                        }
                    }
                    RuleMark(x: .value("Current", current.weekEndDate))
                        .foregroundStyle(GalleryPalette.danger)
                        .lineStyle(StrokeStyle(lineWidth: 2))
                }
                .chartXAxis(.hidden)
                .chartYScale(domain: 0...100)
                .frame(height: 165)

                HStack(spacing: 10) {
                    Button {
                        isPlaying.toggle()
                    } label: {
                        Image(systemName: isPlaying ? "pause.fill" : "play.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)

                    Slider(
                        value: Binding(
                            get: { Double(safeIndex) },
                            set: { selectedIndex = Int($0.rounded()) }
                        ),
                        in: 0...Double(max(1, snapshots.count - 1))
                    )
                }

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    MetricTile(
                        label: "Composite",
                        value: current.score.composite.map(String.init) ?? "—",
                        detail: L10n.zoneLabel(current.score.zone, language: lang),
                        tint: GalleryPalette.colorForScore(current.score.composite)
                    )
                    MetricTile(
                        label: "252D Drawdown",
                        value: L10n.formattedPercent(current.marketContext.spxDrawdownPct, decimals: 1),
                        detail: current.marketContext.spxClose.map { "SPX \(Int($0.rounded()))" }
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
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    EyebrowHeader(eyebrow: "Stress-Test Lab", title: "What-If Simulator")
                    Spacer()
                    StatusPill(
                        text: "\(result.baselineComposite) → \(result.stressedComposite) (\(L10n.signedDelta(result.compositeDelta)))",
                        color: GalleryPalette.colorForScore(result.stressedComposite)
                    )
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(ShockPreset.all) { preset in
                            Button(preset.name) {
                                adjustments = preset.pillarAdjustments
                            }
                            .buttonStyle(.bordered)
                            .controlSize(.small)
                        }
                        Button("Reset") {
                            adjustments = [:]
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }

                ForEach(TimeMachineEngine.orderedPillarIds, id: \.self) { id in
                    let delta = adjustments[id] ?? 0
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text(L10n.pillarName(id, language: lang))
                                .font(.caption.weight(.semibold))
                            Spacer()
                            Text("\(result.pillarScores[id].map(String.init) ?? "—") (\(L10n.signedDelta(delta)))")
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(GalleryPalette.colorForDelta(delta))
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
            VStack(alignment: .leading, spacing: 10) {
                EyebrowHeader(
                    eyebrow: "±26-Week De-Clustered",
                    title: "Top 5 Historical Analogs",
                    subtitle: "Descriptive historical context only."
                )

                ForEach(analogs) { match in
                    Button {
                        if let idx = history.dataset.snapshots.firstIndex(where: { $0.weekEndDate == match.snapshot.weekEndDate }) {
                            selectedIndex = idx
                            adjustments = [:]
                        }
                    } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(match.snapshot.weekEndDate)
                                    .font(.system(size: 13, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(.primary)
                                Text("Score \(match.snapshot.score.composite.map(String.init) ?? "—") · 12M \(L10n.formattedPercent(match.snapshot.marketContext.fwdReturn12mPct, decimals: 1))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            StatusPill(text: "\(match.similarityPct)%", color: GalleryPalette.accent)
                        }
                        .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                    if match.id != analogs.last?.id {
                        Divider()
                    }
                }
            }
        }
    }
}
