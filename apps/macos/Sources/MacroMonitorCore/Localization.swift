import Foundation

public enum AppLanguage: String, CaseIterable, Codable, Sendable, Identifiable {
    case en = "en"
    case zhCN = "zh-CN"
    case zhTW = "zh-TW"

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .en: return "English"
        case .zhCN: return "简体中文"
        case .zhTW: return "繁體中文"
        }
    }
}

public enum AppAppearance: String, CaseIterable, Codable, Sendable, Identifiable {
    case auto
    case light
    case dark

    public var id: String { rawValue }

    public func label(for language: AppLanguage) -> String {
        switch (self, language) {
        case (.auto, .en): return "Auto"
        case (.auto, .zhCN): return "自动"
        case (.auto, .zhTW): return "自動"
        case (.light, .en): return "Light"
        case (.light, .zhCN): return "浅色"
        case (.light, .zhTW): return "淺色"
        case (.dark, .en): return "Dark"
        case (.dark, .zhCN): return "深色"
        case (.dark, .zhTW): return "深色"
        }
    }
}

public enum L10n {
    public static func pillarName(_ id: String, language: AppLanguage) -> String {
        switch (id, language) {
        case ("liquidity", .en): return "Liquidity"
        case ("liquidity", .zhCN): return "流动性"
        case ("liquidity", .zhTW): return "流動性"
        case ("rates", .en): return "Fed / Rates"
        case ("rates", .zhCN): return "美联储 / 利率"
        case ("rates", .zhTW): return "聯準會 / 利率"
        case ("inflation", .en): return "Inflation"
        case ("inflation", .zhCN): return "通胀"
        case ("inflation", .zhTW): return "通膨"
        case ("growth", .en): return "Growth"
        case ("growth", .zhCN): return "经济增长"
        case ("growth", .zhTW): return "經濟成長"
        case ("labor", .en): return "Labor"
        case ("labor", .zhCN): return "就业"
        case ("labor", .zhTW): return "就業"
        case ("credit", .en): return "Credit"
        case ("credit", .zhCN): return "信用利差"
        case ("credit", .zhTW): return "信用利差"
        case ("earnings", .en): return "Earnings"
        case ("earnings", .zhCN): return "企业盈利"
        case ("earnings", .zhTW): return "企業獲利"
        case ("breadth", .en): return "Breadth"
        case ("breadth", .zhCN): return "市场广度"
        case ("breadth", .zhTW): return "市場廣度"
        case ("positioning", .en): return "Positioning"
        case ("positioning", .zhCN): return "仓位与波动"
        case ("positioning", .zhTW): return "倉位與波動"
        default: return id.capitalized
        }
    }

    public static func zoneLabel(_ zone: String, language: AppLanguage) -> String {
        switch (zone.lowercased(), language) {
        case ("defensive", .en): return "Defensive"
        case ("defensive", .zhCN): return "防御"
        case ("defensive", .zhTW): return "防禦"
        case ("cautious", .en): return "Cautious"
        case ("cautious", .zhCN): return "谨慎"
        case ("cautious", .zhTW): return "謹慎"
        case ("mixed", .en): return "Mixed signals"
        case ("mixed", .zhCN): return "信号分化"
        case ("mixed", .zhTW): return "訊號分化"
        case ("supportive", .en), ("risk_supportive", .en), ("risk-supportive", .en): return "Risk supportive"
        case ("supportive", .zhCN), ("risk_supportive", .zhCN), ("risk-supportive", .zhCN): return "偏支持"
        case ("supportive", .zhTW), ("risk_supportive", .zhTW), ("risk-supportive", .zhTW): return "偏支持"
        case ("euphoric", .en): return "Euphoric"
        case ("euphoric", .zhCN): return "过热"
        case ("euphoric", .zhTW): return "過熱"
        default: return zone.capitalized
        }
    }

    public static func freshnessLabel(_ freshness: String, language: AppLanguage) -> String {
        switch (freshness.lowercased(), language) {
        case ("fresh", .en): return "Fresh"
        case ("fresh", .zhCN): return "最新"
        case ("fresh", .zhTW): return "最新"
        case ("stale", .en): return "Stale"
        case ("stale", .zhCN): return "陈旧"
        case ("stale", .zhTW): return "陳舊"
        default:
            switch language {
            case .en: return "Unavailable"
            case .zhCN: return "不可用"
            case .zhTW: return "無法取得"
            }
        }
    }

    public static func navTitle(_ key: String, language: AppLanguage) -> String {
        switch (key, language) {
        case ("overview", .en): return "Overview"
        case ("overview", .zhCN): return "总览"
        case ("overview", .zhTW): return "總覽"
        case ("indicators", .en): return "Indicators"
        case ("indicators", .zhCN): return "指标库"
        case ("indicators", .zhTW): return "指標庫"
        case ("sectors", .en): return "Sectors"
        case ("sectors", .zhCN): return "行业轮动"
        case ("sectors", .zhTW): return "產業輪動"
        case ("senate", .en): return "Senate Trades"
        case ("senate", .zhCN): return "参议员交易"
        case ("senate", .zhTW): return "參議員交易"
        case ("timeMachine", .en): return "Time Machine"
        case ("timeMachine", .zhCN): return "宏观时光机"
        case ("timeMachine", .zhTW): return "宏觀時光機"
        case ("settings", .en): return "Settings"
        case ("settings", .zhCN): return "设置"
        case ("settings", .zhTW): return "設定"
        default: return key
        }
    }

    public static func signedDelta(_ delta: Int) -> String {
        if delta > 0 { return "+\(delta)" }
        if delta < 0 { return "−\(abs(delta))" }
        return "0"
    }

    public static func formattedPercent(_ value: Double?, decimals: Int = 2, signed: Bool = true) -> String {
        guard let value else { return "—" }
        let format = "%.\(decimals)f%%"
        if signed && value > 0 {
            return "+" + String(format: format, value)
        }
        return String(format: format, value)
    }
}
