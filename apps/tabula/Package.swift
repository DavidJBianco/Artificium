// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Tabula",
    platforms: [.macOS("15.0")],
    targets: [.executableTarget(name: "Tabula", path: "Sources")]
)
