import Foundation

public struct AnalogMatch: Sendable, Equatable, Identifiable {
    public var id: String { snapshot.weekEndDate }
    public let snapshot: WeeklyMacroSnapshot
    public let distance: Double
    public let similarityPct: Int
    public let overlappingPillars: Int
}

public struct ShockPreset: Sendable, Equatable, Identifiable {
    public let id: String
    public let name: String
    public let description: String
    public let pillarAdjustments: [String: Int]

    public static let all: [ShockPreset] = [
        ShockPreset(
            id: "stagflation",
            name: "Stagflation Shock",
            description: "Sticky inflation, restrictive rates, slowing growth.",
            pillarAdjustments: ["inflation": -28, "rates": -22, "growth": -25, "credit": -15]
        ),
        ShockPreset(
            id: "credit-crunch",
            name: "Credit Crunch",
            description: "Widening HY spreads, liquidity drain, rising VIX.",
            pillarAdjustments: ["credit": -35, "liquidity": -30, "positioning": -28, "breadth": -20]
        ),
        ShockPreset(
            id: "goldilocks",
            name: "Goldilocks Soft Landing",
            description: "Cooling inflation, easing financial conditions, broad rally.",
            pillarAdjustments: ["inflation": 22, "rates": 18, "liquidity": 16, "breadth": 18]
        ),
        ShockPreset(
            id: "volmageddon",
            name: "Volatility Spike",
            description: "Sudden VIX surge and narrow market internals.",
            pillarAdjustments: ["positioning": -35, "breadth": -25, "credit": -12]
        ),
    ]
}

public struct WhatIfResult: Sendable, Equatable {
    public let baselineComposite: Int
    public let stressedComposite: Int
    public let compositeDelta: Int
    public let stressedZone: String
    public let pillarScores: [String: Int]
    public let pillarDeltas: [String: Int]
}

public enum TimeMachineEngine {
    public static let pillarWeights: [String: Double] = [
        "liquidity": 15,
        "rates": 15,
        "inflation": 10,
        "growth": 10,
        "labor": 10,
        "credit": 10,
        "earnings": 10,
        "breadth": 10,
        "positioning": 10,
    ]

    public static let orderedPillarIds: [String] = [
        "liquidity",
        "rates",
        "inflation",
        "growth",
        "labor",
        "credit",
        "earnings",
        "breadth",
        "positioning",
    ]

    public static func zone(for score: Int) -> String {
        switch score {
        case ..<21: return "defensive"
        case 21 ... 40: return "cautious"
        case 41 ... 60: return "mixed"
        case 61 ... 80: return "supportive"
        default: return "euphoric"
        }
    }

    public static func evaluateWhatIf(
        baselinePillars: [String: Int?],
        adjustments: [String: Int]
    ) -> WhatIfResult {
        var baselineWeighted = 0.0
        var stressedWeighted = 0.0
        var totalWeight = 0.0
        var stressedScores: [String: Int] = [:]
        var deltas: [String: Int] = [:]

        for id in orderedPillarIds {
            guard let baseScore = baselinePillars[id] ?? nil,
                  let weight = pillarWeights[id] else {
                continue
            }
            let delta = adjustments[id] ?? 0
            let stressed = min(100, max(0, baseScore + delta))
            stressedScores[id] = stressed
            deltas[id] = stressed - baseScore
            baselineWeighted += Double(baseScore) * weight
            stressedWeighted += Double(stressed) * weight
            totalWeight += weight
        }

        let baseComposite = totalWeight > 0 ? Int((baselineWeighted / totalWeight).rounded()) : 0
        let stressedComposite = totalWeight > 0 ? Int((stressedWeighted / totalWeight).rounded()) : 0

        return WhatIfResult(
            baselineComposite: baseComposite,
            stressedComposite: stressedComposite,
            compositeDelta: stressedComposite - baseComposite,
            stressedZone: zone(for: stressedComposite),
            pillarScores: stressedScores,
            pillarDeltas: deltas
        )
    }

    public static func findHistoricalAnalogs(
        queryPillars: [String: Int?],
        snapshots: [WeeklyMacroSnapshot],
        pillarStats: [String: PillarDistributionStat],
        excludeWeekEndDate: String? = nil,
        topK: Int = 5,
        minOverlap: Int = 6,
        exclusionWeeks: Int = 26
    ) -> [AnalogMatch] {
        var scored: [(snapshot: WeeklyMacroSnapshot, distance: Double, overlap: Int, timestamp: TimeInterval)] = []
        scored.reserveCapacity(snapshots.count)

        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withFullDate]

        let excludeTimestamp: TimeInterval? = excludeWeekEndDate.flatMap { formatter.date(from: $0)?.timeIntervalSince1970 }
        let exclusionSeconds = Double(exclusionWeeks) * 7.0 * 86_400.0

        for snap in snapshots {
            guard let snapDate = formatter.date(from: snap.weekEndDate) else { continue }
            let ts = snapDate.timeIntervalSince1970
            if let excludeTimestamp, abs(ts - excludeTimestamp) < exclusionSeconds {
                continue
            }

            var sumSq = 0.0
            var weightSum = 0.0
            var overlap = 0

            for id in orderedPillarIds {
                guard let qVal = queryPillars[id] ?? nil,
                      let cVal = snap.score.pillars[id]?.score,
                      let stat = pillarStats[id],
                      stat.std > 0.001,
                      let weight = pillarWeights[id] else {
                    continue
                }
                let diff = (Double(qVal) - Double(cVal)) / stat.std
                sumSq += weight * diff * diff
                weightSum += weight
                overlap += 1
            }

            guard overlap >= minOverlap, weightSum > 0 else { continue }
            let rms = sqrt(sumSq / weightSum)
            scored.append((snap, rms, overlap, ts))
        }

        scored.sort { $0.distance < $1.distance }

        var selected: [AnalogMatch] = []
        var selectedTimestamps: [TimeInterval] = []

        for candidate in scored {
            if selected.count >= topK { break }
            let tooClose = selectedTimestamps.contains { abs($0 - candidate.timestamp) < exclusionSeconds }
            if tooClose { continue }

            let similarity = Int((100.0 * exp(-candidate.distance / 2.2)).rounded())
            selected.append(
                AnalogMatch(
                    snapshot: candidate.snapshot,
                    distance: candidate.distance,
                    similarityPct: min(100, max(0, similarity)),
                    overlappingPillars: candidate.overlap
                )
            )
            selectedTimestamps.append(candidate.timestamp)
        }

        return selected
    }
}
