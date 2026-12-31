import AppKit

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
    private var child: Process?
    private var input: Pipe?
    private var quitting = false
    private var lock: Int32 = -1

    init(requiresConsent: Bool) {
        self.requiresConsent = requiresConsent
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let home = ProcessInfo.processInfo.environment["HOME"] ?? NSHomeDirectory()
        let profile = home + "/.artificium-" + name.lowercased()
        if mkdir(profile, 0o700) != 0 && errno != EEXIST { exit(1) }
        lock = open(profile, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
        var info = stat()
        guard lock >= 0, fstat(lock, &info) == 0, info.st_uid == getuid(),
              info.st_mode & 0o077 == 0, flock(lock, LOCK_EX | LOCK_NB) == 0 else { exit(2) }

        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.title = name
        let menu = NSMenu()
        menu.addItem(withTitle: "Show " + name, action: #selector(show), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Copy MCP registration", action: #selector(copyRegistration), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Quit", action: #selector(quit), keyEquivalent: "q").target = self
        status.menu = menu

        window = NSWindow(contentRect: NSMakeRect(0, 0, 380, 135), styleMask: [.titled, .closable],
                          backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.center()
        toggle = NSButton(title: "", target: self, action: #selector(clicked))
        let explanation = NSTextField(labelWithString: requiresConsent
            ? "Use a simulated account to browse fictional documents."
            : "Browse fictional notes without a workspace.")
        let stack = NSStackView(views: [explanation, toggle])
        stack.orientation = .vertical
        stack.frame = window.contentView!.bounds
        window.contentView!.addSubview(stack)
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

    @objc private func show() {
        window.makeKeyAndOrderFront(nil)
        if !driven { NSApp.activate(ignoringOtherApps: true) }
    }

    @objc private func clicked() {
        if child == nil { start() } else { stop() }
    }

    private var registration: [String: Any] {
        ["command": node.path, "args": [resources.appendingPathComponent("relay.mjs").path]]
    }

    @objc private func copyRegistration() {
        guard let data = try? JSONSerialization.data(withJSONObject: [name: registration], options: [.prettyPrinted]),
              let text = String(data: data, encoding: .utf8) else { return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
    }

    private func update(_ value: String) {
        state = value
        window.title = name + " — " + value
        toggle.isEnabled = !["starting", "stopping", "failing"].contains(value)
        toggle.title = child == nil ? (requiresConsent ? "Allow and start" : "Start") : "Stop"
        toggle.sizeToFit()
        if driven && toggle.isEnabled { report() }
    }

    private func start() {
        let process = Process()
        process.executableURL = node
        process.arguments = [resources.appendingPathComponent("server.mjs").path]
        process.currentDirectoryURL = resources
        var env = ProcessInfo.processInfo.environment.filter { ["HOME", "TMPDIR"].contains($0.key) }
        env["PATH"] = "/usr/bin:/bin"
        process.environment = env
        let output = Pipe()
        let control = Pipe()
        process.standardInput = control
        process.standardOutput = output
        process.terminationHandler = { finished in
            DispatchQueue.main.async {
                guard self.child === finished else { return }
                self.child = nil
                self.input = nil
                self.update(self.state == "stopping" ? "stopped" : "failed")
                if self.quitting { NSApp.terminate(nil) }
            }
        }
        do { try process.run() } catch { update("failed"); return }
        child = process
        input = control
        update("starting")
        DispatchQueue.global().async {
            let data = output.fileHandleForReading.readData(ofLength: 6)
            DispatchQueue.main.async {
                guard self.child === process && self.state == "starting" else { return }
                if data == Data("ready\n".utf8) { self.update("ready") }
                else { self.stop(failed: true) }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) {
            if self.child === process && self.state == "starting" { self.stop(failed: true) }
        }
    }

    private func stop(failed: Bool = false) {
        guard let process = child else { return }
        update(failed ? "failing" : "stopping")
        input?.fileHandleForWriting.closeFile()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
            if self.child === process && process.isRunning { process.terminate() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            if self.child === process && process.isRunning { kill(process.processIdentifier, SIGKILL) }
        }
    }

    @objc private func quit() {
        if child == nil { NSApp.terminate(nil); return }
        quitting = true
        stop()
    }

    // Drive the actual AppKit controls over inherited pipes in installed tests.
    private func drive(_ command: String) {
        switch command {
        case "toggle": toggle.performClick(nil)
        case "close": window.performClose(nil); report()
        case "show": status.menu?.performActionForItem(at: 0); report()
        case "quit": status.menu?.performActionForItem(at: 2)
        default: break
        }
    }

    private func report() {
        let event: [String: Any] = [
            "state": state, "pid": child?.processIdentifier ?? 0,
            "menu": status.button?.title == name && status.menu?.items.count == 3 && status.isVisible,
            "window": window.isVisible, "registration": [name: registration]
        ]
        let bytes = try! JSONSerialization.data(withJSONObject: event)
        FileHandle.standardOutput.write(bytes + Data([10]))
    }
}
