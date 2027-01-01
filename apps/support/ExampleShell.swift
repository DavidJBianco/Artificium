import AppKit
import ArtificiumDesktop
#if canImport(ArtificiumUI)
import ArtificiumUI
import SwiftUI
#endif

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
    #if canImport(ArtificiumUI)
    private let overview = NSHostingView(rootView: AnyView(EmptyView()))
    private var destination: String?
    #endif
    private var state = "stopped"
    private let server: ServerSupervisor
    private var http: NSButton!
    private var profile: URL!
    private let targets = ["codex", "claude-desktop", "claude-code"]
    private let target = NSPopUpButton()
    private let transport = NSPopUpButton()
    private var check: NSButton!
    private var revision = ""
    private let feedback = NSTextField(labelWithString: "")
    private var install: NSButton!
    private var remove: NSButton!
    private var quitting = false
    private var lock: ProfileLock?
    private var applicationOwner: ApplicationInstance?
    private var eventBuffer = Data()

    init(requiresConsent: Bool) {
        self.requiresConsent = requiresConsent
        server = ServerSupervisor(shutdown: requiresConsent ? .escalating : .cooperative(deadline: 4))
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let home = ProcessInfo.processInfo.environment["HOME"] ?? NSHomeDirectory()
        profile = URL(fileURLWithPath: home).appendingPathComponent(".artificium-" + name.lowercased())
        do {
            if requiresConsent {
                applicationOwner = try ApplicationInstance(file: profile.appendingPathComponent("app.lock"),
                    namespace: "org.artificium.lucerna.reopen") { [weak self] in
                        guard let self, self.window != nil else { return }
                        let hidden = !self.window.isVisible
                        self.show()
                        if self.driven && hidden { self.report() }
                    }
                guard applicationOwner != nil else { exit(2) }
            }
            // Interoperate with the previous reference shell's directory lock.
            lock = try ProfileLock(directory: profile)
        } catch ProfileLock.Failure.occupied { exit(2) }
        catch { exit(3) }
        server.onOutput = { [weak self] id, chunk in
            guard let self, id == self.server.generation else { return }
            self.eventBuffer.append(chunk)
            while let end = self.eventBuffer.firstIndex(of: 10) {
                let line = String(decoding: self.eventBuffer[..<end], as: UTF8.self)
                self.eventBuffer.removeSubrange(...end)
                if self.driven && (line.hasPrefix("clients ") || line == "replaced") {
                    self.feedback.stringValue = line
                    self.report()
                }
            }
            if self.eventBuffer.count > 4096 { self.server.stop() }
        }
        server.onShutdownDelay = { [weak self] _ in
            self?.feedback.stringValue = "Still stopping…"
        }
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

        window = NSWindow(contentRect: NSMakeRect(0, 0, 675, 265), styleMask: [.titled, .closable],
                          backing: .buffered, defer: false)
        #if canImport(ArtificiumUI)
        window.setContentSize(NSSize(width: 700, height: 475))
        #endif
        window.isReleasedWhenClosed = false
        window.center()
        toggle = NSButton(title: "", target: self, action: #selector(clicked))
        #if canImport(ArtificiumUI)
        overview.widthAnchor.constraint(equalToConstant: 400).isActive = true
        let explanation = overview
        #else
        let explanation = NSTextField(labelWithString: requiresConsent
            ? "Use a simulated account to browse fictional documents."
            : "Browse fictional notes without a workspace.")
        #endif
        http = NSButton(checkboxWithTitle: "Enable local HTTP for this launch", target: nil, action: nil)
        let stack = NSStackView(views: [explanation, http, toggle])
        stack.orientation = .vertical
        let layout = NSStackView()
        do {
            target.addItems(withTitles: ["Codex", "Claude Desktop", "Claude Code project"])
            transport.addItems(withTitles: ["stdio", "HTTP"])
            for popup in [target, transport] {
                popup.target = self
                popup.action = #selector(resetSetup)
            }
            check = NSButton(title: "Check", target: self, action: #selector(edit))
            install = NSButton(title: "Configure", target: self, action: #selector(edit))
            remove = NSButton(title: "Remove", target: self, action: #selector(edit))
            let sidebar = NSStackView(views: [NSTextField(labelWithString: "Sample settings only"),
                target, transport, check, install, remove, feedback])
            sidebar.orientation = .vertical
            sidebar.widthAnchor.constraint(equalToConstant: 205).isActive = true
            resetSetup()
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

    @objc private func resetSetup() {
        #if canImport(ArtificiumUI)
        present(nil)
        #endif
        revision = ""
        install.isEnabled = false
        remove.isEnabled = false
        feedback.stringValue = ""
        let enabled = target.indexOfSelectedItem != 1 && http.state == .on && state == "ready"
        if !enabled { transport.selectItem(at: 0) }
        transport.isEnabled = enabled
    }

    @objc private func edit(_ sender: NSButton) {
        let task = Process()
        let pipe = Pipe()
        task.executableURL = node
        let action = sender === check ? "check" : (sender === remove ? "remove" : "configure")
        task.arguments = [resources.appendingPathComponent("setup.mjs").path, targets[target.indexOfSelectedItem],
                          transport.indexOfSelectedItem == 0 ? "stdio" : "http", action, revision,
                          registration.command, registration.args[0]]
        task.environment = ["HOME": profile.deletingLastPathComponent().path, "PATH": "/usr/bin:/bin"]
        task.standardOutput = pipe
        task.standardInput = FileHandle.nullDevice
        do {
            try task.run()
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            task.waitUntilExit()
            guard task.terminationStatus == 0,
                  let result = try JSONSerialization.jsonObject(with: data) as? [String: String],
                  let version = result["revision"], let status = result["state"]
            else { throw CocoaError(.fileReadUnknown) }
            #if canImport(ArtificiumUI)
            present(result["file"], status: status)
            #endif
            revision = version
            install.isEnabled = status == "missing" || status == "configured"
            remove.isEnabled = status == "configured"
            feedback.stringValue = sender === remove ? "Removed" : status.capitalized
        } catch {
            resetSetup()
            feedback.stringValue = "Check settings"
        }
        if driven { report() }
    }

    // Lucerna opts in. Tabula builds the same controls with its local AppKit label.
    #if canImport(ArtificiumUI)
    private func present(_ file: String?, status: String = "") {
        destination = file
        let tone: StatusTone
        switch state {
        case "ready": tone = .ready
        case "failed", "failing": tone = .error
        case "starting", "stopping": tone = .working
        default: tone = .neutral
        }
        let title = name
        let value = state.capitalized
        let client = target.titleOfSelectedItem ?? ""
        let scope = targets[target.indexOfSelectedItem] == "claude-code" ? "Project" : "User"
        let change: String
        switch status {
        case "missing": change = "Add registration"
        case "configured": change = "Keep or remove"
        default: change = "No change"
        }
        let method = transport.titleOfSelectedItem ?? ""
        overview.rootView = AnyView(VStack(alignment: .leading, spacing: 12) {
            CompanionHeader(title: title, subtitle: "Use a simulated account to browse fictional documents.",
                icon: Image(nsImage: NSApp.applicationIconImage), style: .compact)
            CompanionStatusRow(title: "Server", value: value, tone: tone)
            if let file {
                Divider()
                ClientReviewSummary(client: client, scope: scope, transport: method, destination: file,
                    change: change,
                    risk: status == "different" ? "A different registration already exists." : nil)
            }
        })
    }
    #endif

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
        resetSetup()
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
        eventBuffer = Data()
        let launch = UUID().uuidString
        env["ARTIFICIUM_LAUNCH"] = launch
        if driven { env["ARTIFICIUM_FIXTURE"] = "1" }
        if driven && !requiresConsent {
            // The test driver simulates a trusted CLI receipt bound to this launch.
            let receipt = profile.appendingPathComponent("stop.json")
            server.confirmsExternalStop = { [weak self] generation, pid in
                guard generation == self?.server.generation,
                      let bytes = try? Data(contentsOf: receipt), bytes.count <= 4096,
                      let result = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any]
                else { return false }
                return result["pid"] as? Int32 == pid && result["generation"] as? String == launch
            }
        }
        server.start(executable: node, arguments: args, directory: resources,
                     environment: env, ready: requiresConsent ? Data("ready\n".utf8) : nil,
                     startup: requiresConsent ? Data("library synthetic\n".utf8) : Data())
        if !requiresConsent, let id = server.generation { poll(id, launch: launch) }
    }

    private func poll(_ id: UUID, launch: String) {
        guard server.generation == id, server.state == .starting else { return }
        let file = profile.appendingPathComponent("status.json")
        if let bytes = try? Data(contentsOf: file), bytes.count <= 4096,
           let values = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
           values["pid"] as? Int32 == server.pid, values["generation"] as? String == launch {
            server.reportReady(generation: id)
            return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.poll(id, launch: launch) }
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
        case "external-stop":
            if let id = server.generation { server.send(Data("external-stop\n".utf8), generation: id) }
        case "clients", "replace":
            if let id = server.generation {
                server.send(Data((command == "clients" ? "status\n" : "replace\n").utf8), generation: id)
            }
        case "codex", "claude-desktop", "claude-code", "codex-http", "claude-code-http":
            target.selectItem(at: targets.firstIndex(of: command.replacingOccurrences(of: "-http", with: ""))!)
            transport.selectItem(at: command.hasSuffix("-http") ? 1 : 0)
            resetSetup()
            check.performClick(nil)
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
        var event: [String: Any] = [
            "state": state, "pid": server.pid ?? 0, "setup": feedback.stringValue,
            "menu": status.button?.title == name && status.menu?.items.count == 3 && status.isVisible,
            "window": window.isVisible, "registration": try! JSONSerialization.jsonObject(with: registration.json(named: name))
        ]
        #if canImport(ArtificiumUI)
        event["destination"] = destination
        #endif
        let bytes = try! JSONSerialization.data(withJSONObject: event)
        FileHandle.standardOutput.write(bytes + Data([10]))
    }
}
