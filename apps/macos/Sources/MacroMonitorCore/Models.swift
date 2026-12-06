import Foundation

// MARK: - Risk Score & Weekly Delta

public struct RiskScoreResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let methodologyVersion: String
    public let score: Int?
    public let zone: String
    public let coverage: Int
    public let components: [RiskScoreComponent]
    public let weeklyBaseline: WeeklyRiskBaseline?

    public init(
        generatedAt: String,
        methodologyVersion: String,
        score: Int?,
        zone: String,
        coverage: Int,
        components: [RiskScoreComponent],
        weeklyBaseline: WeeklyRiskBaseline? = nil
    ) {
        self.generatedAt = generatedAt
        self.methodologyVersion = methodologyVersion
        self.score = score
        self.zone = zone
        self.coverage = coverage
        self.components = components
        self.weeklyBaseline = weeklyBaseline
    }
}

public struct RiskScoreComponent: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let weight: Double
    public let score: Int?
    public let contribution: Double?
    public let observationDate: String?
    public let inputsUsed: Int
    public let inputsExpected: Int
    public let usedInputIds: [String]
    public let rationale: String?

    public var isAlphaProxy: Bool {
        id == "growth" || id == "earnings" || id == "positioning"
    }
}

public struct WeeklyRiskBaseline: Codable, Sendable, Equatable {
    public let weekEndDate: String
    public let score: Int?
    public let pillars: [String: Int?]

    public func pillarScore(for id: String) -> Int? {
        pillars[id] ?? nil
    }
}

// MARK: - Indicators

public struct IndicatorsResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let readings: [IndicatorReading]
    public let summary: IndicatorSummary?
}

public struct IndicatorSummary: Codable, Sendable, Equatable {
    public let fresh: Int
    public let stale: Int
    public let unavailable: Int
}

public struct IndicatorReading: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let pillarId: String
    public let indicator: String
    public let provider: String
    public let providerShort: String
    public let value: Double?
    public let displayValue: String
    public let unit: String
    public let transformation: String?
    public let observationDate: String?
    public let fetchedAt: String
    public let freshness: String
    public let sourceUrl: String?
    public let seriesId: String?
    public let errorCode: String?
    public let errorMessage: String?
}

// MARK: - Market Snapshot

public struct MarketSnapshotResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let markets: [MarketSnapshotCard]
    public let cache: CacheMetadata?
}

public struct MarketSnapshotCard: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let symbol: String
    public let name: String
    public let displayValue: String
    public let displayMove: String?
    public let value: Double?
    public let observationAt: String?
    public let provider: String
    public let sourceUrl: String?
    public let status: String
    public let tone: String?
}

public struct CacheMetadata: Codable, Sendable, Equatable {
    public let backend: String?
    public let status: String?
    public let expiresAt: String?
}

// MARK: - AI Market Insight

public struct MarketInsightResponse: Codable, Sendable, Equatable {
    public let insight: DailyMarketInsight
    public let cache: CacheMetadata
    public let provider: MarketInsightProvider?
}

public struct MarketInsightProvider: Codable, Sendable, Equatable {
    public let geminiConfigured: Bool
    public let model: String?
}

public struct MarketInsightContent: Codable, Sendable, Equatable {
    public let brief: String
    public let detailed: MarketInsightDetailed
}

public struct MarketInsightDetailed: Codable, Sendable, Equatable {
    public let headline: String
    public let overview: String
    public let keySignals: [String]
    public let risks: [String]
    public let watchNext: [String]
}

public struct DailyMarketInsight: Codable, Sendable, Equatable {
    public let reportDate: String
    public let generatedAt: String
    public let model: String
    public let brief: String
    public let detailed: MarketInsightDetailed
    public let translations: [String: MarketInsightContent]?

    public func localizedContent(for language: AppLanguage) -> MarketInsightContent {
        if language != .en, let translated = translations?[language.rawValue] {
            return translated
        }
        return MarketInsightContent(brief: brief, detailed: detailed)
    }
}

// MARK: - Market News

public struct MarketNewsResponse: Codable, Sendable, Equatable {
    public let feed: MarketNewsFeed
    public let cache: CacheMetadata
}

public struct MarketNewsFeed: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let model: String?
    public let items: [MarketNewsItem]
}

public struct MarketNewsTranslation: Codable, Sendable, Equatable {
    public let headline: String
    public let summary: String
    public let category: String
}

public struct MarketNewsItem: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let source: String
    public let headline: String
    public let summary: String
    public let publishedAt: String
    public let url: String
    public let category: String
    public let translations: [String: MarketNewsTranslation]?

    public func localizedHeadline(for language: AppLanguage) -> String {
        if language != .en, let value = translations?[language.rawValue]?.headline, !value.isEmpty {
            return value
        }
        return headline
    }

    public func localizedSummary(for language: AppLanguage) -> String {
        if language != .en, let value = translations?[language.rawValue]?.summary, !value.isEmpty {
            return value
        }
        return summary
    }

    public func localizedCategory(for language: AppLanguage) -> String {
        if language != .en, let value = translations?[language.rawValue]?.category, !value.isEmpty {
            return value
        }
        return category
    }
}

// MARK: - NFCI

public struct NfciYtdResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let year: Int
    public let seriesId: String
    public let source: String
    public let sourceUrl: String?
    public let frequency: String?
    public let points: [NfciPoint]
    public let statistics: NfciStatistics?
    public let observationDate: String?
    public let freshness: String
    public let cache: CacheMetadata?
}

public struct NfciPoint: Codable, Sendable, Equatable, Identifiable {
    public var id: String { date }
    public let date: String
    public let value: Double
}

public struct NfciStatistics: Codable, Sendable, Equatable {
    public let latest: NfciPoint?
    public let ytdStart: NfciPoint?
    public let ytdHigh: NfciPoint?
    public let ytdLow: NfciPoint?
    public let ytdChange: Double?
    public let fourWeekChange: Double?
    public let direction: String?
}

// MARK: - Prime Book / Form PF

public struct PrimeBookResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let range: String
    public let provider: String?
    public let points: [PrimeBookPoint]
    public let latest: PrimeBookPoint?
    public let metrics: PrimeBookMetrics?
    public let freshness: String
    public let sourceMode: String?
    public let licenseNote: String?
}

public struct PrimeBookPoint: Codable, Sendable, Equatable, Identifiable {
    public var id: String { date }
    public let date: String
    public let provider: String
    public let grossLeverage: Double?
    public let netLeverage: Double?
    public let longShortRatio: Double?
    public let displayLongShortRatio: Double?
    public let sourceUrl: String?

    enum CodingKeys: String, CodingKey {
        case date
        case provider
        case grossLeverage = "gross_leverage"
        case netLeverage = "net_leverage"
        case longShortRatio = "long_short_ratio"
        case displayLongShortRatio = "display_long_short_ratio"
        case sourceUrl = "source_url"
    }
}

public struct PrimeBookMetricStat: Codable, Sendable, Equatable {
    public let value: Double?
    public let change1W: Double?
    public let change1M: Double?
    public let change3M: Double?
    public let change1Y: Double?
    public let percentile: Double?
}

public struct PrimeBookMetrics: Codable, Sendable, Equatable {
    public let grossLeverage: PrimeBookMetricStat?
    public let netLeverage: PrimeBookMetricStat?
    public let longShortRatio: PrimeBookMetricStat?
    public let momentumLongShortRatio: PrimeBookMetricStat?
}

// MARK: - Fund Flows & Flow vs Breadth

public struct FundFlowsResponse: Codable, Sendable, Equatable {
    public let status: String
    public let generatedAt: String
    public let weeks: [FundFlowWeek]
    public let errorMessage: String?
}

public struct FundFlowWeek: Codable, Sendable, Equatable, Identifiable {
    public var id: String { weekEnding }
    public let weekEnding: String
    public let domestic: Double?
    public let world: Double?
    public let bonds: Double?
    public let mutualDomestic: Double?
    public let etfDomestic: Double?
}

public struct FlowBreadthResponse: Codable, Sendable, Equatable {
    public let status: String
    public let generatedAt: String
    public let points: [FlowBreadthPoint]
    public let errorMessage: String?
}

public struct FlowBreadthPoint: Codable, Sendable, Equatable, Identifiable {
    public var id: String { weekEnding }
    public let weekEnding: String
    public let domesticFlow: Double?
    public let priceStartDate: String?
    public let priceEndDate: String?
    public let rspSpyReturnPct: Double?
}

// MARK: - Economic Calendar & Releases / Revisions

public struct EconomicCalendarResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let windowStart: String
    public let windowEnd: String
    public let source: String
    public let sourceUrl: String?
    public let status: String
    public let events: [EconomicCalendarEvent]
    public let errorMessage: String?
}

public struct EconomicCalendarEvent: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let category: String
    public let name: String
    public let date: String
    public let importance: String
    public let sourceUrl: String?
}

public struct ReleaseRevisionResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let source: String
    public let sourceUrl: String?
    public let status: String
    public let series: [ReleaseRevisionSeries]
    public let errorMessage: String?
}

public struct ReleaseRevisionValue: Codable, Sendable, Equatable {
    public let releaseDate: String
    public let observationDate: String
    public let value: Double
    public let unit: String
}

public struct ReleaseRevisionSeries: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let label: String
    public let seriesId: String
    public let releaseName: String
    public let unit: String
    public let sourceUrl: String?
    public let status: String
    public let latest: ReleaseRevisionValue?
    public let prior: ReleaseRevisionValue?
    public let revisedPriorValue: Double?
    public let revision: Double?
    public let revisionObservationDate: String?
    public let releaseIsRevisionOnly: Bool?
    public let errorMessage: String?
}

// MARK: - Sectors

public struct SectorViewResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let methodologyVersion: String
    public let benchmark: String
    public let sectors: [SectorMetric]
}

public struct SectorMetric: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let symbol: String
    public let name: String
    public let score: Int?
    public let oneDayReturn: Double?
    public let fiveDayReturn: Double?
    public let twentyDayReturn: Double?
    public let relativeTwentyDayReturn: Double?
    public let rsi14: Double?
    public let annualizedVolatility20: Double?
    public let observationDate: String?
    public let trend: String
    public let sourceUrl: String?
}

// MARK: - Senate Trades

public enum SenateWindow: String, CaseIterable, Sendable, Identifiable {
    case d30 = "30D"
    case d90 = "90D"
    case ytd = "YTD"
    case y1 = "1Y"

    public var id: String { rawValue }
}

public struct SenateTradesResponse: Codable, Sendable, Equatable {
    public let generatedAt: String
    public let window: String
    public let windowStart: String
    public let ruleVersion: String
    public let status: String
    public let lastSuccessfulRefresh: String?
    public let freshness: String
    public let overview: SenateOverview
    public let bipartisan: [SenateBipartisanRow]
    public let popularByParty: [String: [SenatePartyRankRow]]
    public let transactions: [SenateTransaction]
    public let errorMessage: String?
}

public struct SenateOverview: Codable, Sendable, Equatable {
    public let eligiblePurchases: Int
    public let distinctSenatorHouseholds: Int
    public let bipartisanTickers: Int
    public let medianDisclosureLagDays: Double?
}

public struct SenateAmountRange: Codable, Sendable, Equatable {
    public let lower: Double?
    public let upper: Double?
    public let display: String
}

public struct SenateBipartisanRow: Codable, Sendable, Equatable, Identifiable {
    public var id: String { ticker }
    public let ticker: String
    public let company: String
    public let democraticBuyers: Int
    public let republicanBuyers: Int
    public let totalDistinctBuyers: Int
    public let purchaseEvents: Int
    public let amountRange: SenateAmountRange
    public let latestTradeDate: String
}

public struct SenatePartyRankRow: Codable, Sendable, Equatable, Identifiable {
    public var id: String { "\(party)-\(ticker)" }
    public let party: String
    public let ticker: String
    public let company: String
    public let distinctBuyers: Int
    public let purchaseEvents: Int
    public let amountRange: SenateAmountRange
    public let latestTradeDate: String
}

public struct SenateTransaction: Codable, Sendable, Equatable, Identifiable {
    public var id: String { sourceId }
    public let sourceId: String
    public let senatorName: String
    public let partyAtTrade: String
    public let state: String?
    public let owner: String
    public let transactionDate: String
    public let disclosureDate: String
    public let disclosureLagDays: Int?
    public let canonicalTicker: String?
    public let tickerAtTrade: String?
    public let assetName: String
    public let transactionType: String
    public let amountRange: SenateAmountRange
    public let filingUrl: String?
    public let eligiblePurchase: Bool
}

// MARK: - Macro Time Machine

public struct TimeMachineHistoryResponse: Codable, Sendable, Equatable {
    public let dataset: TimeMachineDataset
    public let episodes: [TimeMachineEpisode]
    public let annotations: [TimeMachineAnnotation]
}

public struct TimeMachineDataset: Codable, Sendable, Equatable {
    public let version: String
    public let methodologyVersion: String
    public let generatedAt: String
    public let startDate: String
    public let endDate: String
    public let weekCount: Int
    public let pillarStats: [String: PillarDistributionStat]
    public let snapshots: [WeeklyMacroSnapshot]
}

public struct PillarDistributionStat: Codable, Sendable, Equatable {
    public let mean: Double
    public let std: Double
    public let count: Int
}

public struct WeeklyMacroSnapshot: Codable, Sendable, Equatable, Identifiable {
    public var id: String { weekEndDate }
    public let weekEndDate: String
    public let inputs: [String: HistoricalInputEntry]
    public let score: SnapshotScoreSummary
    public let marketContext: SnapshotMarketContext
}

public struct HistoricalInputEntry: Codable, Sendable, Equatable {
    public let value: Double?
    public let observationDate: String?
    public let effectiveAvailableDate: String?
    public let lagAdjusted: Bool
    public let seriesId: String
}

public struct SnapshotScoreSummary: Codable, Sendable, Equatable {
    public let composite: Int?
    public let exactComposite: Double?
    public let zone: String
    public let coverage: Int
    public let availableInputs: Int
    public let expectedInputs: Int
    public let missingKeys: [String]
    public let pillars: [String: PillarSnapshotScore]
}

public struct PillarSnapshotScore: Codable, Sendable, Equatable {
    public let score: Int?
    public let weight: Double
    public let contribution: Double?
    public let exactContribution: Double?
    public let availableCount: Int
    public let expectedCount: Int
    public let observationDate: String?
    public let usedInputIds: [String]
}

public struct SnapshotMarketContext: Codable, Sendable, Equatable {
    public let spxClose: Double?
    public let spxDrawdownPct: Double?
    public let fwdReturn3mPct: Double?
    public let fwdReturn6mPct: Double?
    public let fwdReturn12mPct: Double?
    public let topSector3m: SectorOutcomeExtremum?
    public let worstSector3m: SectorOutcomeExtremum?
    public let sectorRel20d: [String: Double?]?
}

public struct SectorOutcomeExtremum: Codable, Sendable, Equatable {
    public let symbol: String
    public let returnPct: Double
}

public struct TimeMachineEpisode: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let startDate: String
    public let endDate: String
    public let focusWeekEndDate: String
    public let accentColor: String
    public let label: [String: String]
    public let shortLabel: [String: String]
    public let summary: [String: String]

    public func localizedLabel(for language: AppLanguage) -> String {
        label[language.rawValue] ?? label["en"] ?? id
    }

    public func localizedShortLabel(for language: AppLanguage) -> String {
        shortLabel[language.rawValue] ?? shortLabel["en"] ?? id
    }

    public func localizedSummary(for language: AppLanguage) -> String {
        summary[language.rawValue] ?? summary["en"] ?? ""
    }
}

public struct TimeMachineAnnotation: Codable, Sendable, Equatable, Identifiable {
    public let id: String
    public let startDate: String
    public let endDate: String
    public let headline: [String: String]
    public let detail: [String: String]

    public func localizedHeadline(for language: AppLanguage) -> String {
        headline[language.rawValue] ?? headline["en"] ?? ""
    }

    public func localizedDetail(for language: AppLanguage) -> String {
        detail[language.rawValue] ?? detail["en"] ?? ""
    }
}
