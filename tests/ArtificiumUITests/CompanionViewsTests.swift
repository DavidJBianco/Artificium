import AppKit
import SwiftUI
import XCTest
import ArtificiumUI

final class CompanionViewsTests: XCTestCase {
    @MainActor
    private func render<V: View>(_ view: V, width: CGFloat, dark: Bool = false) throws -> CGImage {
        _ = NSApplication.shared
        let renderer = ImageRenderer(content: view.frame(width: width)
            .environment(\.colorScheme, dark ? .dark : .light))
        return try XCTUnwrap(renderer.cgImage)
    }

    @MainActor
    func testHeaderAdaptsToSidebarAndLongSubtitle() async throws {
        let icon = Image(systemName: "book")
        let small = CompanionHeader(title: "Library", icon: icon, style: .compact)
        let large = CompanionHeader(title: "Library", icon: icon)
        let wrapped = CompanionHeader(title: "Library", subtitle: String(repeating: "Read offline. ", count: 8), icon: icon)
        let height = try render(large, width: 200).height
        XCTAssertLessThan(try render(small, width: 200).height, height)
        XCTAssertGreaterThan(try render(wrapped, width: 200).height, height)
    }

    @MainActor
    func testRowReflowsAndSymbolsRemainDistinctWithoutColor() async throws {
        let value = "Waiting for permission to open the selected folder"
        let row = CompanionStatusRow(title: "Library", value: value, tone: .working)
        XCTAssertGreaterThan(try render(row, width: 165).height, try render(row, width: 600).height)
        let detail = CompanionStatusRow(title: "Library", value: value, tone: .warning, detail: "Choose a folder.")
        XCTAssertGreaterThan(try render(detail, width: 165).height, try render(row, width: 165).height)
        for dark in [true, false] {
            var images = Set<[UInt8]>()
            for tone in [StatusTone.ready, .neutral, .working, .warning, .error] {
                let sample = CompanionStatusRow(title: "Server", value: "Sample", tone: tone)
                let image = try render(sample, width: 230, dark: dark)
                // Compare just the symbol silhouettes, ignoring all hue and text.
                var mask = [UInt8](repeating: 0, count: 72 * image.height)
                try mask.withUnsafeMutableBytes { buffer in
                    let context = try XCTUnwrap(CGContext(data: buffer.baseAddress, width: 18, height: image.height,
                        bitsPerComponent: 8, bytesPerRow: 72, space: CGColorSpaceCreateDeviceRGB(),
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
                    context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
                }
                let alpha = stride(from: 3, to: mask.count, by: 4).map { mask[$0] }
                XCTAssertTrue(alpha.contains { $0 > 0 })
                images.insert(alpha)
            }
            XCTAssertEqual(images.count, 5)
        }
    }

    @MainActor
    func testReviewMakesRoomForRiskAndUnbrokenDestinations() async throws {
        func summary(_ path: String, _ risk: String? = nil) -> ClientReviewSummary {
            ClientReviewSummary(client: "Editor", scope: "Project", transport: "stdio",
                destination: path, change: "Add entry", risk: risk)
        }
        let path = "/Fictional/" + String(repeating: "é", count: 90)
        let height = try render(summary(path), width: 220).height
        XCTAssertGreaterThan(height, try render(summary("/Draft"), width: 220).height)
        XCTAssertGreaterThan(try render(summary(path, "Other people may see this path."), width: 220).height, height)
    }
}

@MainActor
private final class ActionTarget: NSObject {
    var count = 0
    @objc func performAction() { count += 1 }
}

extension CompanionViewsTests {
    @MainActor
    func testAdjacentRecoveryShortcutSurvivesViewReplacement() async throws {
        _ = NSApplication.shared
        let window = NSWindow(contentRect: NSMakeRect(0, 0, 400, 280), styleMask: [.titled], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        defer { window.close() }
        let host = NSHostingView(rootView: CompanionStatusRow(title: "Server", value: "Stopped", tone: .error,
            detail: "Check the folder."))
        let target = ActionTarget()
        let button = NSButton(title: "Choose Folder", target: target, action: #selector(ActionTarget.performAction))
        button.keyEquivalent = "o"
        button.keyEquivalentModifierMask = .command
        let stack = NSStackView(views: [host, button])
        stack.orientation = .vertical
        window.contentView = stack
        window.layoutIfNeeded()
        let key = try XCTUnwrap(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
            timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "o",
            charactersIgnoringModifiers: "o", isARepeat: false, keyCode: 31))
        XCTAssertEqual(button.accessibilityLabel(), "Choose Folder")
        XCTAssertTrue(window.performKeyEquivalent(with: key))
        XCTAssertEqual(target.count, 1)
        button.isEnabled = false
        _ = window.performKeyEquivalent(with: key)
        XCTAssertEqual(target.count, 1)
        stack.removeView(host)
        stack.insertArrangedSubview(NSTextField(labelWithString: "Offline"), at: 0)
        button.isEnabled = true
        XCTAssertTrue(window.performKeyEquivalent(with: key))
        XCTAssertEqual(target.count, 2)
    }
}
