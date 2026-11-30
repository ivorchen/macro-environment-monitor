// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "MacroMonitorMac",
    defaultLocalization: "en",
    platforms: [
        .macOS(.v14),
    ],
    products: [
        .library(
            name: "MacroMonitorCore",
            targets: ["MacroMonitorCore"]
        ),
        .executable(
            name: "MacroMonitorMac",
            targets: ["MacroMonitorMac"]
        ),
    ],
    targets: [
        .target(
            name: "MacroMonitorCore",
            path: "Sources/MacroMonitorCore"
        ),
        .executableTarget(
            name: "MacroMonitorMac",
            dependencies: ["MacroMonitorCore"],
            path: "Sources/MacroMonitorMac"
        ),
        .testTarget(
            name: "MacroMonitorCoreTests",
            dependencies: ["MacroMonitorCore"],
            path: "Tests/MacroMonitorCoreTests"
        ),
    ]
)
