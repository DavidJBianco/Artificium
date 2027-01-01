// swift-tools-version: 5.9
import PackageDescription
import Foundation

// Use the isolated source package verified by the example builder.
let fixture = ProcessInfo.processInfo.environment["ARTIFICIUM_SOURCE"]!

let package = Package(
    name: "Lucerna",
    platforms: [.macOS("15.0")],
    dependencies: [.package(path: fixture)],
    targets: [.executableTarget(name: "Lucerna", dependencies: [
        .product(name: "ArtificiumUI", package: "artificium-desktop"),
        .product(name: "ArtificiumDesktop", package: "artificium-desktop")
    ], path: "Sources")]
)
