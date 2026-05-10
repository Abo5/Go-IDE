// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "EditorKit",
    platforms: [
        .iOS(.v16),
        .macOS(.v13)
    ],
    products: [
        .library(name: "EditorKit", targets: ["EditorKit"])
    ],
    dependencies: [
        .package(path: "../Core")
    ],
    targets: [
        .target(
            name: "EditorKit",
            dependencies: ["Core"],
            path: "Sources/EditorKit"
        ),
        .testTarget(
            name: "EditorKitTests",
            dependencies: ["EditorKit", "Core"],
            path: "Tests/EditorKitTests"
        )
    ]
)
