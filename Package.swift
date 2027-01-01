// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Artificium",
    platforms: [.macOS("15.0")],
    products: [
        .library(name: "ArtificiumDesktop", targets: ["ArtificiumDesktop"]),
        .library(name: "ArtificiumUI", targets: ["ArtificiumUI"])
    ],
    targets: [
        .target(name: "ArtificiumDesktop"),
        .target(name: "ArtificiumUI"),
        .testTarget(name: "ArtificiumUITests", dependencies: ["ArtificiumUI"], path: "tests/ArtificiumUITests"),
        .testTarget(name: "ArtificiumDesktopTests", dependencies: ["ArtificiumDesktop"], path: "tests/ArtificiumDesktopTests")
    ]
)
