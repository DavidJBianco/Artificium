// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Artificium",
    platforms: [.macOS("15.0")],
    products: [.library(name: "ArtificiumDesktop", targets: ["ArtificiumDesktop"])],
    targets: [
        .target(name: "ArtificiumDesktop"),
        .testTarget(name: "ArtificiumDesktopTests", dependencies: ["ArtificiumDesktop"], path: "tests/ArtificiumDesktopTests")
    ]
)
