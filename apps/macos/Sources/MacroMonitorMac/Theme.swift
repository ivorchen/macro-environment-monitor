import AppKit
import MacroMonitorCore
import SwiftUI

enum GalleryPalette {
    static let canvas = Color(nsColor: NSColor(name: nil) { appearance in
        appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(red: 0.04, green: 0.043, blue: 0.051, alpha: 1)
            : NSColor(red: 0.965, green: 0.965, blue: 0.961, alpha: 1)
    })

    static let surface = Color(nsColor: NSColor(name: nil) { appearance in
        appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(red: 0.075, green: 0.082, blue: 0.094, alpha: 1)
            : NSColor.white
    })

    static let recessed = Color(nsColor: NSColor(name: nil) { appearance in
        appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(red: 0.105, green: 0.114, blue: 0.130, alpha: 1)
            : NSColor(red: 0.96, green: 0.96, blue: 0.97, alpha: 1)
    })

    static let border = Color(nsColor: NSColor(name: nil) { appearance in
        appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(white: 1, alpha: 0.11)
            : NSColor(white: 0, alpha: 0.09)
    })

    static let positive = Color(red: 0.09, green: 0.58, blue: 0.36)
    static let warning = Color(red: 0.80, green: 0.50, blue: 0.09)
    static let danger = Color(red: 0.82, green: 0.24, blue: 0.24)
    static let accent = Color(red: 0.15, green: 0.39, blue: 0.92)

    static func colorForScore(_ score: Int?) -> Color {
        guard let score else { return .secondary }
        switch score {
        case 61...: return positive
        case 41...60: return warning
        default: return danger
        }
    }

    static func colorForFreshness(_ freshness: String) -> Color {
        switch freshness.lowercased() {
        case "fresh": return positive
        case "stale": return warning
        default: return danger
        }
    }

    static func colorForDelta(_ delta: Int?) -> Color {
        guard let delta else { return .secondary }
        if delta > 0 { return positive }
        if delta < 0 { return danger }
        return .secondary
    }
}

struct MonogramMark: View {
    var size: CGFloat = 26

    var body: some View {
        ZStack {
            Circle()
                .fill(Color(nsColor: NSColor(red: 0.04, green: 0.04, blue: 0.04, alpha: 1)))
                .overlay(
                    Circle()
                        .strokeBorder(Color.white.opacity(0.22), lineWidth: 1)
                )
            Text("MM")
                .font(.system(size: size * 0.42, weight: .bold, design: .serif))
                .italic()
                .foregroundStyle(.white)
        }
        .frame(width: size, height: size)
    }
}

struct GalleryCard<Content: View>: View {
    let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        content
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(GalleryPalette.surface)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(GalleryPalette.border, lineWidth: 1)
            )
    }
}

struct EyebrowHeader: View {
    let eyebrow: String
    let title: String
    var subtitle: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Circle()
                    .fill(GalleryPalette.accent)
                    .frame(width: 5, height: 5)
                Text(eyebrow.uppercased())
                    .font(.system(size: 10, weight: .semibold, design: .monospaced))
                    .tracking(1.0)
                    .foregroundStyle(.secondary)
            }
            Text(title)
                .font(.system(size: 20, weight: .semibold))
                .tracking(-0.4)
            if let subtitle {
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

struct StatusPill: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.system(size: 11, weight: .medium, design: .monospaced))
            .foregroundStyle(color)
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(color.opacity(0.12))
            .clipShape(Capsule())
            .overlay(Capsule().strokeBorder(color.opacity(0.30), lineWidth: 1))
    }
}

struct MetricTile: View {
    let label: String
    let value: String
    var detail: String? = nil
    var tint: Color = .primary

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label.uppercased())
                .font(.system(size: 10, weight: .medium, design: .monospaced))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(size: 20, weight: .semibold, design: .monospaced))
                .monospacedDigit()
                .foregroundStyle(tint)
            if let detail {
                Text(detail)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(GalleryPalette.recessed)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(GalleryPalette.border, lineWidth: 1)
        )
    }
}
