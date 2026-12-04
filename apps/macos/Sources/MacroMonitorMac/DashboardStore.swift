import Foundation
import MacroMonitorCore
import Observation
import SwiftUI

enum SidebarSection: String, CaseIterable, Identifiable {
    case overview
    case indicators
    case sectors
    case senate
    case timeMachine
    case settings

    var id: String { rawValue }

    var symbolName: String {
        switch self {
        case .overview: return "square.grid.2x2"
        case .indicators: return "waveform.path.ecg"
        case .sectors: return "chart.bar.xaxis"
        case .senate: return "building.columns"
        case .timeMachine: return "clock.arrow.circlepath"
        case .settings: return "gearshape"
        }
    }
}

@MainActor
@Observable
final class DashboardStore {
    var settings: AppSettings {
        didSet {
            settingsStore.save(settings)
        }
    }

    var selectedSection: SidebarSection = .overview
    var isRefreshing = false
    var lastUpdated: Date?
    var connectionError: String?

    var riskScore: RiskScoreResponse?
    var indicators: IndicatorsResponse?
    var marketSnapshot: MarketSnapshotResponse?
    var marketInsight: MarketInsightResponse?
    var marketNews: MarketNewsResponse?
    var nfci: NfciYtdResponse?
    var primeBook: PrimeBookResponse?
    var fundFlows: FundFlowsResponse?
    var flowBreadth: FlowBreadthResponse?
    var economicCalendar: EconomicCalendarResponse?
    var releaseRevisions: ReleaseRevisionResponse?
    var sectors: SectorViewResponse?
    var senateTrades: SenateTradesResponse?
    var timeMachine: TimeMachineHistoryResponse?

    var isGeneratingInsight = false
    var insightError: String?
    var selectedNfciYear: Int = Calendar.current.component(.year, from: Date())
    var selectedSenateWindow: SenateWindow = .d90
    var selectedNewsCategory: String = "All"

    private let settingsStore: AppSettingsStore
    private var autoRefreshTask: Task<Void, Never>?

    init(settingsStore: AppSettingsStore = AppSettingsStore()) {
        self.settingsStore = settingsStore
        self.settings = settingsStore.load()
    }

    var preferredColorScheme: ColorScheme? {
        switch settings.appearance {
        case .auto: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }

    var menuBarTitle: String {
        if let score = riskScore?.score {
            return "MM \(score)"
        }
        return "MM"
    }

    func startAutoRefresh() {
        autoRefreshTask?.cancel()
        autoRefreshTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15 * 60))
                if Task.isCancelled { break }
                await self?.refreshAll()
            }
        }
    }

    func makeClient() throws -> MacroAPIClient {
        try MacroAPIClient.make(baseURLString: settings.serverURL)
    }

    func refreshAll() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        connectionError = nil
        defer { isRefreshing = false }

        let client: MacroAPIClient
        do {
            client = try makeClient()
        } catch {
            connectionError = error.localizedDescription
            return
        }

        let year = selectedNfciYear
        let senateWindow = selectedSenateWindow

        async let riskTask = capture { try await client.fetchRiskScore() }
        async let indicatorsTask = capture { try await client.fetchIndicators() }
        async let snapshotTask = capture { try await client.fetchMarketSnapshot() }
        async let insightTask = capture { try await client.fetchMarketInsight() }
        async let newsTask = capture { try await client.fetchMarketNews() }
        async let nfciTask = capture { try await client.fetchNfci(year: year) }
        async let primeBookTask = capture { try await client.fetchPrimeBook() }
        async let fundFlowsTask = capture { try await client.fetchFundFlows() }
        async let flowBreadthTask = capture { try await client.fetchFlowBreadth() }
        async let calendarTask = capture { try await client.fetchEconomicCalendar() }
        async let revisionsTask = capture { try await client.fetchReleaseRevisions() }
        async let sectorsTask = capture { try await client.fetchSectors() }
        async let senateTask = capture { try await client.fetchSenateTrades(window: senateWindow) }

        let (rRisk, rInd, rSnap, rIns, rNews, rNfci, rPb, rFf, rFb, rCal, rRev, rSec, rSen) = await (
            riskTask, indicatorsTask, snapshotTask, insightTask, newsTask,
            nfciTask, primeBookTask, fundFlowsTask, flowBreadthTask,
            calendarTask, revisionsTask, sectorsTask, senateTask
        )

        var anySuccess = false
        var firstError: String?

        func apply<T>(_ result: Result<T, Error>, assign: (T) -> Void) {
            switch result {
            case .success(let value):
                assign(value)
                anySuccess = true
            case .failure(let error):
                if firstError == nil {
                    firstError = error.localizedDescription
                }
            }
        }

        apply(rRisk) { self.riskScore = $0 }
        apply(rInd) { self.indicators = $0 }
        apply(rSnap) { self.marketSnapshot = $0 }
        apply(rIns) { self.marketInsight = $0 }
        apply(rNews) { self.marketNews = $0 }
        apply(rNfci) { self.nfci = $0 }
        apply(rPb) { self.primeBook = $0 }
        apply(rFf) { self.fundFlows = $0 }
        apply(rFb) { self.flowBreadth = $0 }
        apply(rCal) { self.economicCalendar = $0 }
        apply(rRev) { self.releaseRevisions = $0 }
        apply(rSec) { self.sectors = $0 }
        apply(rSen) { self.senateTrades = $0 }

        if anySuccess {
            lastUpdated = Date()
            connectionError = nil
        } else {
            connectionError = firstError ?? "Unable to reach Macro Environment Monitor backend."
        }
    }

    func loadTimeMachineIfNeeded() async {
        guard timeMachine == nil else { return }
        do {
            let client = try makeClient()
            timeMachine = try await client.fetchTimeMachineHistory()
        } catch {
            connectionError = error.localizedDescription
        }
    }

    func reloadNfci(year: Int) async {
        selectedNfciYear = year
        do {
            let client = try makeClient()
            nfci = try await client.fetchNfci(year: year)
        } catch {
            connectionError = error.localizedDescription
        }
    }

    func reloadSenate(window: SenateWindow) async {
        selectedSenateWindow = window
        do {
            let client = try makeClient()
            senateTrades = try await client.fetchSenateTrades(window: window)
        } catch {
            connectionError = error.localizedDescription
        }
    }

    func triggerGeminiInsight() async {
        guard !isGeneratingInsight else { return }
        isGeneratingInsight = true
        insightError = nil
        defer { isGeneratingInsight = false }
        do {
            let client = try makeClient()
            marketInsight = try await client.generateMarketInsight()
        } catch {
            insightError = error.localizedDescription
        }
    }

    func testConnection(urlString: String) async -> Result<RiskScoreResponse, Error> {
        await capture {
            let client = try MacroAPIClient.make(baseURLString: urlString)
            return try await client.pingServer()
        }
    }

    private func capture<T: Sendable>(_ operation: @Sendable () async throws -> T) async -> Result<T, Error> {
        do {
            return .success(try await operation())
        } catch {
            return .failure(error)
        }
    }
}
