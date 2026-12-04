import Foundation

public struct AppSettings: Codable, Sendable, Equatable {
    public static let defaultServerURL = "http://127.0.0.1:3000"

    public var serverURL: String
    public var language: AppLanguage
    public var appearance: AppAppearance

    public init(
        serverURL: String = AppSettings.defaultServerURL,
        language: AppLanguage = .en,
        appearance: AppAppearance = .auto
    ) {
        self.serverURL = serverURL
        self.language = language
        self.appearance = appearance
    }
}

public final class AppSettingsStore: @unchecked Sendable {
    private let defaults: UserDefaults
    private let key = "macro-monitor-app-settings-v1"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    public func load() -> AppSettings {
        guard let data = defaults.data(forKey: key),
              let decoded = try? JSONDecoder().decode(AppSettings.self, from: data) else {
            return AppSettings()
        }
        return decoded
    }

    public func save(_ settings: AppSettings) {
        if let encoded = try? JSONEncoder().encode(settings) {
            defaults.set(encoded, forKey: key)
        }
    }
}
