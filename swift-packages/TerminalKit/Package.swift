// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "TerminalKit",
    platforms: [
        .iOS(.v16),
        .macOS(.v13)
    ],
    products: [
        .library(name: "TerminalKit", targets: ["TerminalKit"])
    ],
    dependencies: [
        .package(path: "../Core")
    ],
    targets: [
        .target(
            name: "TerminalKit",
            dependencies: ["Core"],
            path: "Sources/TerminalKit"
        ),
        .testTarget(
            name: "TerminalKitTests",
            dependencies: ["TerminalKit", "Core"],
            path: "Tests/TerminalKitTests"
        )
    ]
)
