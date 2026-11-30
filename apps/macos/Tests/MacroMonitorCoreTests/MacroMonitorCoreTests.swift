import Foundation
import Testing
@testable import MacroMonitorCore

private final class StubHTTPSession: HTTPDataSession, @unchecked Sendable {
    var handler: ((URLRequest) throws -> (Data, URLResponse))?

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        guard let handler else {
            throw URLError(.badServerResponse)
        }
        return try handler(request)
    }
}

@Suite("MacroMonitorCore")
struct MacroMonitorCoreTests {
    @Test("Rejects invalid server URLs and accepts http/https")
    func rejectsInvalidBaseURL() throws {
        #expect(throws: MacroAPIError.self) {
            _ = try MacroAPIClient.make(baseURLString: "ftp://example.com")
        }
        #expect(throws: MacroAPIError.self) {
            _ = try MacroAPIClient.make(baseURLString: "not-a-url")
        }
        let local = try MacroAPIClient.make(baseURLString: "http://127.0.0.1:3000")
        let remote = try MacroAPIClient.make(baseURLString: "https://macro.example.com")
        #expect(local.baseURL.host == "127.0.0.1")
        #expect(remote.baseURL.scheme == "https")
    }

    @Test("Decodes risk score and weekly baseline")
    func decodesRiskScoreWithWeeklyBaseline() async throws {
        let json = """
        {
          "generatedAt": "2026-11-30T00:00:00.000Z",
          "methodologyVersion": "macro-risk-v2-alpha",
          "score": 58,
          "zone": "mixed",
          "coverage": 100,
          "components": [
            {
              "id": "liquidity",
              "weight": 15,
              "score": 58,
              "contribution": 8.7,
              "observationDate": "2026-11-27",
              "inputsUsed": 2,
              "inputsExpected": 2,
              "usedInputIds": ["nfci-level", "nfci-four-week-change"],
              "rationale": "Neutral liquidity"
            }
          ],
          "weeklyBaseline": {
            "weekEndDate": "2026-11-27",
            "score": 55,
            "pillars": { "liquidity": 54, "rates": null }
          }
        }
        """
        let session = StubHTTPSession()
        session.handler = { req in
            let response = HTTPURLResponse(url: req.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (Data(json.utf8), response)
        }
        let client = try MacroAPIClient.make(baseURLString: "http://127.0.0.1:3000", session: session)
        let risk = try await client.fetchRiskScore()
        #expect(risk.score == 58)
        #expect(risk.coverage == 100)
        #expect(risk.weeklyBaseline?.score == 55)
        #expect(risk.weeklyBaseline?.pillarScore(for: "liquidity") == 54)
        #expect(risk.weeklyBaseline?.pillarScore(for: "rates") == nil)
    }

    @Test("Surfaces server error message on HTTP 429")
    func surfacesServerErrorMessageOnNon2xx() async throws {
        let session = StubHTTPSession()
        session.handler = { req in
            let response = HTTPURLResponse(url: req.url!, statusCode: 429, httpVersion: nil, headerFields: nil)!
            return (Data(#"{"error":"Daily Gemini quota reached"}"#.utf8), response)
        }
        let client = try MacroAPIClient.make(baseURLString: "http://127.0.0.1:3000", session: session)
        await #expect(throws: MacroAPIError.httpStatus(429, "Daily Gemini quota reached")) {
            _ = try await client.generateMarketInsight()
        }
    }

    @Test("Selects localized AI insight with English fallback")
    func localizedInsightFallback() {
        let detailed = MarketInsightDetailed(
            headline: "Mixed regime",
            overview: "Overview text",
            keySignals: ["A", "B", "C"],
            risks: ["R1", "R2"],
            watchNext: ["W1", "W2"]
        )
        let zhDetailed = MarketInsightDetailed(
            headline: "信号分化",
            overview: "中文概览",
            keySignals: ["A", "B", "C"],
            risks: ["R1", "R2"],
            watchNext: ["W1", "W2"]
        )
        let insight = DailyMarketInsight(
            reportDate: "2026-11-29",
            generatedAt: "2026-11-29T18:00:00Z",
            model: "gemini-2.5-flash",
            brief: "English brief",
            detailed: detailed,
            translations: ["zh-CN": MarketInsightContent(brief: "中文摘要", detailed: zhDetailed)]
        )
        #expect(insight.localizedContent(for: .en).brief == "English brief")
        #expect(insight.localizedContent(for: .zhCN).brief == "中文摘要")
        #expect(insight.localizedContent(for: .zhTW).brief == "English brief")
    }

    @Test("Evaluates What-If stress deltas and regime zones")
    func whatIfEvaluationAndZoneClassification() {
        let baseline: [String: Int?] = [
            "liquidity": 60, "rates": 40, "inflation": 55,
            "growth": 65, "labor": 65, "credit": 70,
            "earnings": 80, "breadth": 50, "positioning": 45,
        ]
        let noChange = TimeMachineEngine.evaluateWhatIf(baselinePillars: baseline, adjustments: [:])
        #expect(noChange.compositeDelta == 0)
        #expect(noChange.baselineComposite == noChange.stressedComposite)

        let stressed = TimeMachineEngine.evaluateWhatIf(
            baselinePillars: baseline,
            adjustments: ["credit": -40, "liquidity": -40, "positioning": -40]
        )
        #expect(stressed.stressedComposite < stressed.baselineComposite)
        #expect(stressed.pillarScores["credit"] == 30)
        #expect(TimeMachineEngine.zone(for: 18) == "defensive")
        #expect(TimeMachineEngine.zone(for: 72) == "supportive")
    }

    @Test("De-clusters historical analogs across +-26 week windows")
    func historicalAnalogDeClustering() {
        func makeSnap(_ date: String, score: Int) -> WeeklyMacroSnapshot {
            let pillars = Dictionary(
                uniqueKeysWithValues: TimeMachineEngine.orderedPillarIds.map { id in
                    (id, PillarSnapshotScore(score: score, weight: 10, contribution: 5, exactContribution: 5, availableCount: 1, expectedCount: 1, observationDate: date, usedInputIds: []))
                }
            )
            return WeeklyMacroSnapshot(
                weekEndDate: date,
                inputs: [:],
                score: SnapshotScoreSummary(
                    composite: score,
                    exactComposite: Double(score),
                    zone: TimeMachineEngine.zone(for: score),
                    coverage: 100,
                    availableInputs: 16,
                    expectedInputs: 16,
                    missingKeys: [],
                    pillars: pillars
                ),
                marketContext: SnapshotMarketContext(
                    spxClose: 1000,
                    spxDrawdownPct: -20,
                    fwdReturn3mPct: 5,
                    fwdReturn6mPct: 10,
                    fwdReturn12mPct: 15,
                    topSector3m: nil,
                    worstSector3m: nil,
                    sectorRel20d: nil
                )
            )
        }

        let stats = Dictionary(
            uniqueKeysWithValues: TimeMachineEngine.orderedPillarIds.map { ($0, PillarDistributionStat(mean: 50, std: 15, count: 100)) }
        )
        let snapshots = [
            makeSnap("2008-10-10", score: 25),
            makeSnap("2008-10-17", score: 25),
            makeSnap("2020-03-20", score: 27),
            makeSnap("2017-06-09", score: 85),
        ]
        let query = Dictionary(uniqueKeysWithValues: TimeMachineEngine.orderedPillarIds.map { ($0, Optional(25)) })
        let matches = TimeMachineEngine.findHistoricalAnalogs(
            queryPillars: query,
            snapshots: snapshots,
            pillarStats: stats,
            topK: 5,
            minOverlap: 6,
            exclusionWeeks: 26
        )
        #expect(matches.map(\.snapshot.weekEndDate) == ["2008-10-10", "2020-03-20", "2017-06-09"])
        #expect(matches[0].similarityPct == 100)
    }

    @Test("Persists and restores app settings")
    func settingsStoreRoundTrip() {
        let suiteName = "macro-monitor-test-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let store = AppSettingsStore(defaults: defaults)
        let custom = AppSettings(serverURL: "https://macro.internal:3000", language: .zhCN, appearance: .dark)
        store.save(custom)
        #expect(store.load() == custom)
    }

    @Test("Decodes all 14 live backend API endpoints when MACRO_LIVE_API_URL is set")
    func decodesLiveDockerEndpointsIfConfigured() async throws {
        guard let baseURL = ProcessInfo.processInfo.environment["MACRO_LIVE_API_URL"], !baseURL.isEmpty else {
            return
        }
        let client = try MacroAPIClient.make(baseURLString: baseURL)

        let risk = try await client.fetchRiskScore()
        #expect(risk.methodologyVersion == "macro-risk-v2-alpha")
        #expect(risk.components.count == 9)

        let indicators = try await client.fetchIndicators()
        #expect(indicators.readings.count >= 15)

        let snapshot = try await client.fetchMarketSnapshot()
        #expect(snapshot.markets.count == 9)

        let insight = try await client.fetchMarketInsight()
        #expect(!insight.insight.brief.isEmpty)

        let news = try await client.fetchMarketNews()
        #expect(!news.feed.items.isEmpty)

        let nfci = try await client.fetchNfci()
        #expect(!nfci.points.isEmpty)

        let primeBook = try await client.fetchPrimeBook()
        #expect(!primeBook.points.isEmpty)

        let fundFlows = try await client.fetchFundFlows()
        #expect(!fundFlows.weeks.isEmpty)

        let flowBreadth = try await client.fetchFlowBreadth()
        #expect(!flowBreadth.points.isEmpty)

        let calendar = try await client.fetchEconomicCalendar()
        #expect(calendar.status == "ready")

        let revisions = try await client.fetchReleaseRevisions()
        #expect(!revisions.series.isEmpty)

        let sectors = try await client.fetchSectors()
        #expect(sectors.sectors.count == 11)

        let senate = try await client.fetchSenateTrades(window: .d90)
        #expect(!senate.ruleVersion.isEmpty)

        let history = try await client.fetchTimeMachineHistory()
        #expect(history.dataset.snapshots.count > 1000)
        #expect(history.episodes.count == 6)
    }
}
