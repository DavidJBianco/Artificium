// swift-tools-version: 5.9
import PackageDescription
import Foundation

// Resolve an isolated local source tag supplied by the example builder.
let fixture = ProcessInfo.processInfo.environment["ARTIFICIUM_SOURCE"]!

let package = Package(
    name: "Tabula",
    platforms: [.macOS("15.0")],
    dependencies: [.package(url: fixture, exact: "0.1.0")],
    targets: [.executableTarget(name: "Tabula", dependencies: [
        .product(name: "ArtificiumDesktop", package: "Artificium")
    ], path: "Sources")]
)
