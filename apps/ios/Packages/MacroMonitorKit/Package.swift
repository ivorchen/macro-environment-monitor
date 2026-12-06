// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "MacroMonitorKit",
    defaultLocalization: "en",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(
            name: "MacroMonitorKit",
            targets: ["MacroMonitorKit"]
        ),
    ],
    targets: [
        .target(
            name: "MacroMonitorKit",
            path: "Sources/MacroMonitorKit"
        ),
        .testTarget(
            name: "MacroMonitorKitTests",
            dependencies: ["MacroMonitorKit"],
            path: "Tests/MacroMonitorKitTests"
        ),
    ]
)
