import AppKit
import SwiftUI
import XCTest
@testable import ArtificiumUI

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

extension CompanionViewsTests {
    @MainActor
    private func size<Content: View>(_ content: Content, width: CGFloat? = nil) -> NSSize {
        _ = NSApplication.shared
        return NSHostingView(rootView: content.frame(width: width).fixedSize(horizontal: false, vertical: true)).fittingSize
    }

    @MainActor
    func testClientPanelReflowsAndCanHideUnsafeManualSettings() {
        let selection = Binding(get: { "Editor" }, set: { _ in XCTFail("Rendering changed the selected client") })
        func panel(_ warning: String, snippet: String?) -> some View {
            CompanionClientPanel(selection: selection, clients: ["Editor", "Reader", "Project"], label: { $0 },
                busy: false, hint: "Read local settings.", warning: warning, scope: "Current user",
                question: "List documents", file: "/Example/config", instructions: "Keep other entries.",
                snippet: snippet, copy: { _ in XCTFail("Rendering copied a value"); return false }) {
                    Button("Review Settings…") { XCTFail("Rendering requested review") }
                }
        }
        let sample = panel("Only connect trusted clients.", snippet: nil)
        let full = size(sample, width: 600)
        let narrow = size(sample, width: 326)
        XCTAssertEqual(narrow.width, 326, accuracy: 1)
        XCTAssertGreaterThan(narrow.height, full.height)
        XCTAssertGreaterThan(size(panel(String(repeating: "Keep local paths private. ", count: 8), snippet: "{}"),
                                  width: 326).height, narrow.height)
        // Changing a long path in the closed disclosure must not displace the actions.
        XCTAssertEqual(size(panel("Only connect trusted clients.", snippet: String(repeating: "é", count: 500)),
                            width: 600).height, full.height, accuracy: 1)
    }

    @MainActor
    func testAppearanceRowStacksWithoutApplyingAnAppearance() {
        let row = CompanionAppearanceRow(selection: Binding(get: { 1 }, set: { _ in XCTFail("Unexpected change") }),
                                         system: 0, light: 1, dark: 2)
        let narrow = size(row, width: 320)
        XCTAssertEqual(narrow.width, 320, accuracy: 1)
        XCTAssertGreaterThan(narrow.height, size(row, width: 600).height)
    }

    @MainActor
    func testAboutSizesToDetailsAndOptionalLicense() {
        func about(_ copy: String, license: (() -> Void)?) -> some View {
            CompanionAboutPanel(version: "1.2", build: "34", copyright: "Example", showLicense: license) {
                Text("Example")
            } details: { Text(verbatim: copy) }
        }
        let plain = size(about("Local reader", license: nil))
        let licensed = size(about("Local reader", license: { XCTFail("Unexpected license action") }))
        XCTAssertEqual(plain.width, 440, accuracy: 1)
        XCTAssertGreaterThan(licensed.height, plain.height)
        let wrapping = size(about(String(repeating: "Private library. ", count: 30), license: nil))
        XCTAssertEqual(wrapping.width, plain.width, accuracy: 1)
        XCTAssertGreaterThan(wrapping.height, licensed.height)
    }

    @MainActor
    func testLicenseReflowsOnlyTheProseAndPreservesNotices() {
        let prose = "Permission is granted.\n\nKeep this notice.\n\nAS IS."
        for credits in ["Copyright (c) Example", "Copyright (c) Example\nPortions Copyright (c) Other"] {
            let header = "MIT License\n\n" + credits + "\n\n"
            let wrapped = header + "Permission is\n granted.\n \nKeep this\nnotice.\n\nAS IS.\n"
            for source in [wrapped, wrapped.replacingOccurrences(of: "\n", with: "\r\n"), header + prose] {
                let sheet = CompanionLicenseSheet(title: "Example License", text: source,
                                                  unavailable: "Missing") { XCTFail("Unexpected dismissal") }
                XCTAssertEqual(sheet.displayText, header + prose)
            }
        }
    }

    @MainActor
    func testLicenseSheetHandlesMissingTextAndKeepsLongContentScrollable() {
        func sheet(_ source: String?) -> CompanionLicenseSheet {
            CompanionLicenseSheet(title: "License", text: source, unavailable: "Missing") {
                XCTFail("Unexpected dismissal")
            }
        }
        XCTAssertNil(sheet(nil).displayText)
        XCTAssertNil(sheet(" \r\n\t").displayText)
        XCTAssertEqual(sheet("Other\n  indented").displayText, "Other\n  indented")
        let long = sheet("MIT License\n\nCopyright (c) Example\n\n" + String(repeating: "Test prose.\n", count: 400) + "End.")
        XCTAssertTrue(long.displayText?.hasSuffix("Test prose. End.") == true)
        XCTAssertEqual(size(long), size(sheet(nil)))
        XCTAssertEqual(size(long), NSSize(width: 500, height: 460))
    }
}
