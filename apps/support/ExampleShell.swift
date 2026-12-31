import AppKit
import ArtificiumDesktop

// Compiled into each example. This is fixture wiring, outside the library.
@MainActor
final class ExampleShell: NSObject, NSApplicationDelegate {
    private let requiresConsent: Bool
    private let driven = CommandLine.arguments.contains("--drive-ui")
    private let name = Bundle.main.infoDictionary!["CFBundleExecutable"] as! String
    private let node = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/node")
    private let resources = Bundle.main.resourceURL!
    private var status: NSStatusItem!
    private var window: NSWindow!
    private var toggle: NSButton!
    private var state = "stopped"
    private let server = ServerSupervisor()
    private var http: NSButton!
    private var profile: URL!
    private let configure: ((URL, ServerRegistration, Bool) throws -> Void)?
    private let feedback = NSTextField(labelWithString: "")
    private var install: NSButton!
    private var remove: NSButton!
    private var quitting = false
    private var lock: ProfileLock?

    init(requiresConsent: Bool, configure: ((URL, ServerRegistration, Bool) throws -> Void)? = nil) {
        self.requiresConsent = requiresConsent
        self.configure = configure
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let home = ProcessInfo.processInfo.environment["HOME"] ?? NSHomeDirectory()
        profile = URL(fileURLWithPath: home).appendingPathComponent(".artificium-" + name.lowercased())
        do { lock = try ProfileLock(directory: profile) } catch { exit(2) }
        server.onChange = { [weak self] state in
            guard let self else { return }
            self.update(state.rawValue)
            if self.quitting && self.server.pid == nil { NSApp.terminate(nil) }
        }

        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.title = name
        let menu = NSMenu()
        menu.addItem(withTitle: "Show " + name, action: #selector(show), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Copy MCP registration", action: #selector(copyRegistration), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Quit", action: #selector(quit), keyEquivalent: "q").target = self
        status.menu = menu

        window = NSWindow(contentRect: NSMakeRect(0, 0, requiresConsent ? 440 : 590, 195), styleMask: [.titled, .closable],
                          backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.center()
        toggle = NSButton(title: "", target: self, action: #selector(clicked))
        let explanation = NSTextField(labelWithString: requiresConsent
            ? "Use a simulated account to browse fictional documents."
            : "Browse fictional notes without a workspace.")
        http = NSButton(checkboxWithTitle: "Enable local HTTP for this launch", target: nil, action: nil)
        let stack = NSStackView(views: [explanation, http, toggle])
        stack.orientation = .vertical
        let layout = NSStackView()
        if configure != nil {
            install = NSButton(title: "Configure", target: self, action: #selector(edit))
            remove = NSButton(title: "Remove", target: self, action: #selector(edit))
            let sidebar = NSStackView(views: [NSTextField(labelWithString: "Sample client"), install, remove, feedback])
            sidebar.orientation = .vertical
            sidebar.widthAnchor.constraint(equalToConstant: 155).isActive = true
            layout.addArrangedSubview(sidebar)
            let line = NSBox()
            line.boxType = .separator
            layout.addArrangedSubview(line)
        }
        layout.addArrangedSubview(stack)
        layout.frame = window.contentView!.bounds.insetBy(dx: 15, dy: 10)
        window.contentView!.addSubview(layout)
        show()
        if requiresConsent { update("waiting") } else { start() }
        if driven {
            DispatchQueue.global().async {
                while let command = readLine() {
                    DispatchQueue.main.async { self.drive(command) }
                }
                DispatchQueue.main.async { self.quit() }
            }
        }
    }

    @objc private func edit(_ sender: NSButton) {
        do {
            try configure?(profile, registration, sender === remove)
            feedback.stringValue = sender === remove ? "Removed" : "Configured"
        } catch { feedback.stringValue = "Check settings" }
        if driven { report() }
    }

    @objc private func show() {
        window.makeKeyAndOrderFront(nil)
        if !driven { NSApp.activate(ignoringOtherApps: true) }
    }

    @objc private func clicked() {
        if server.pid == nil { start() } else { server.stop() }
    }

    private var registration: ServerRegistration {
        try! ServerRegistration(command: node.path, args: [resources.appendingPathComponent("relay.mjs").path])
    }

    @objc private func copyRegistration() {
        guard let data = try? registration.json(named: name),
              let text = String(data: data, encoding: .utf8) else { return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
    }

    private func update(_ value: String) {
        state = value
        window.title = name + " — " + value
        toggle.isEnabled = !["starting", "stopping", "failing"].contains(value)
        toggle.title = server.pid == nil ? (requiresConsent ? "Allow and start" : "Start") : "Stop"
        http.isEnabled = server.pid == nil
        toggle.sizeToFit()
        if driven && toggle.isEnabled { report() }
    }

    private func start() {
        var env = ProcessInfo.processInfo.environment.filter { ["HOME", "TMPDIR"].contains($0.key) }
        env["PATH"] = "/usr/bin:/bin"
        var args = [resources.appendingPathComponent("server.mjs").path]
        if http.state == .on { args.append("--http") }
        server.start(executable: node, arguments: args, directory: resources,
                     environment: env, ready: Data("ready\n".utf8))
    }

    @objc private func quit() {
        if server.pid == nil { NSApp.terminate(nil); return }
        quitting = true
        server.stop()
    }

    // Drive the actual AppKit controls over inherited pipes in installed tests.
    private func drive(_ command: String) {
        switch command {
        case "http": http.performClick(nil); toggle.performClick(nil)
        case "configure": install?.performClick(nil)
        case "remove": remove?.performClick(nil)
        case "toggle": toggle.performClick(nil)
        case "close": window.performClose(nil); report()
        case "show": status.menu?.performActionForItem(at: 0); report()
        case "quit": status.menu?.performActionForItem(at: 2)
        default: break
        }
    }

    private func report() {
        let event: [String: Any] = [
            "state": state, "pid": server.pid ?? 0, "setup": feedback.stringValue,
            "menu": status.button?.title == name && status.menu?.items.count == 3 && status.isVisible,
            "window": window.isVisible, "registration": try! JSONSerialization.jsonObject(with: registration.json(named: name))
        ]
        let bytes = try! JSONSerialization.data(withJSONObject: event)
        FileHandle.standardOutput.write(bytes + Data([10]))
    }
}
