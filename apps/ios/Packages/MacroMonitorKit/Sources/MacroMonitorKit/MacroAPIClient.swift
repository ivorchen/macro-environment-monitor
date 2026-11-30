import Foundation

public enum MacroAPIError: Error, LocalizedError, Sendable, Equatable {
    case invalidBaseURL(String)
    case httpStatus(Int, String?)
    case decodingFailed(String)
    case networkFailure(String)

    public var errorDescription: String? {
        switch self {
        case .invalidBaseURL(let raw):
            return "Invalid backend URL: \(raw)"
        case .httpStatus(let code, let message):
            if let message, !message.isEmpty {
                return "Server returned HTTP \(code): \(message)"
            }
            return "Server returned HTTP \(code)"
        case .decodingFailed(let detail):
            return "Could not decode server response: \(detail)"
        case .networkFailure(let detail):
            return "Could not reach server: \(detail)"
        }
    }
}

private struct ServerErrorEnvelope: Decodable {
    let error: String?
    let errorMessage: String?
}

public protocol HTTPDataSession: Sendable {
    func data(for request: URLRequest) async throws -> (Data, URLResponse)
}

extension URLSession: HTTPDataSession {}

public struct MacroAPIClient: Sendable {
    public let baseURL: URL
    private let session: any HTTPDataSession
    private let decoder: JSONDecoder

    public init(baseURL: URL, session: any HTTPDataSession = URLSession.shared) {
        self.baseURL = baseURL
        self.session = session
        self.decoder = JSONDecoder()
    }

    public static func make(baseURLString: String, session: any HTTPDataSession = URLSession.shared) throws -> MacroAPIClient {
        let trimmed = baseURLString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https",
              url.host != nil else {
            throw MacroAPIError.invalidBaseURL(baseURLString)
        }
        return MacroAPIClient(baseURL: url, session: session)
    }

    public func fetchRiskScore() async throws -> RiskScoreResponse {
        try await request(path: "/api/risk-score")
    }

    public func fetchIndicators() async throws -> IndicatorsResponse {
        try await request(path: "/api/indicators")
    }

    public func fetchMarketSnapshot() async throws -> MarketSnapshotResponse {
        try await request(path: "/api/market-snapshot")
    }

    public func fetchMarketInsight() async throws -> MarketInsightResponse {
        try await request(path: "/api/market-insight")
    }

    public func generateMarketInsight() async throws -> MarketInsightResponse {
        try await request(path: "/api/market-insight", method: "POST")
    }

    public func fetchMarketNews() async throws -> MarketNewsResponse {
        try await request(path: "/api/market-news")
    }

    public func fetchNfci(year: Int? = nil) async throws -> NfciYtdResponse {
        var query: [URLQueryItem] = []
        if let year {
            query.append(URLQueryItem(name: "year", value: String(year)))
        }
        return try await request(path: "/api/financial-conditions/nfci", queryItems: query)
    }

    public func fetchPrimeBook(range: String = "1Y") async throws -> PrimeBookResponse {
        try await request(
            path: "/api/positioning/prime-book",
            queryItems: [URLQueryItem(name: "range", value: range)]
        )
    }

    public func fetchFundFlows() async throws -> FundFlowsResponse {
        try await request(path: "/api/fund-flows")
    }

    public func fetchFlowBreadth() async throws -> FlowBreadthResponse {
        try await request(path: "/api/flow-breadth")
    }

    public func fetchEconomicCalendar() async throws -> EconomicCalendarResponse {
        try await request(path: "/api/economic-calendar")
    }

    public func fetchReleaseRevisions() async throws -> ReleaseRevisionResponse {
        try await request(path: "/api/release-revisions")
    }

    public func fetchSectors() async throws -> SectorViewResponse {
        try await request(path: "/api/sectors")
    }

    public func fetchSenateTrades(window: SenateWindow = .d90) async throws -> SenateTradesResponse {
        try await request(
            path: "/api/senate-trades",
            queryItems: [URLQueryItem(name: "window", value: window.rawValue)]
        )
    }

    public func fetchTimeMachineHistory() async throws -> TimeMachineHistoryResponse {
        try await request(path: "/api/time-machine/history")
    }

    public func pingServer() async throws -> RiskScoreResponse {
        try await fetchRiskScore()
    }

    private func request<T: Decodable>(
        path: String,
        method: String = "GET",
        queryItems: [URLQueryItem] = []
    ) async throws -> T {
        guard var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
            throw MacroAPIError.invalidBaseURL(baseURL.absoluteString)
        }
        let basePath = components.path.hasSuffix("/") ? String(components.path.dropLast()) : components.path
        components.path = basePath + path
        if !queryItems.isEmpty {
            components.queryItems = queryItems
        }
        guard let url = components.url else {
            throw MacroAPIError.invalidBaseURL(baseURL.absoluteString + path)
        }

        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = method
        urlRequest.timeoutInterval = 60
        urlRequest.setValue("application/json", forHTTPHeaderField: "Accept")

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: urlRequest)
        } catch {
            throw MacroAPIError.networkFailure(error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else {
            throw MacroAPIError.networkFailure("Non-HTTP response received.")
        }

        guard (200 ..< 300).contains(http.statusCode) else {
            let serverMessage = try? decoder.decode(ServerErrorEnvelope.self, from: data)
            throw MacroAPIError.httpStatus(
                http.statusCode,
                serverMessage?.error ?? serverMessage?.errorMessage
            )
        }

        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw MacroAPIError.decodingFailed("\(path): \(error.localizedDescription)")
        }
    }
}
