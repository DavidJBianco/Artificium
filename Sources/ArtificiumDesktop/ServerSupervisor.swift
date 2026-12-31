import Foundation
import Darwin

/// Owns one child. Closing stdin requests shutdown. The first stdout bytes indicate readiness.
@MainActor
public final class ServerSupervisor {
    public enum State: String { case stopped, starting, ready, stopping, failing, failed }
    public private(set) var state: State = .stopped
    public var pid: Int32? { child?.processIdentifier }
    public var onChange: ((State) -> Void)?
    private var child: Process?
    private var input: Pipe?

    public init() {}

    private func change(_ next: State) {
        state = next
        onChange?(next)
    }

    public func start(executable: URL, arguments: [String], directory: URL,
                      environment: [String: String], ready: Data, timeout: TimeInterval = 12) {
        guard child == nil else { return }
        guard (1...4096).contains(ready.count), timeout.isFinite, timeout > 0 else { change(.failed); return }
        let process = Process()
        process.executableURL = executable
        process.arguments = arguments
        process.currentDirectoryURL = directory
        process.environment = environment
        let output = Pipe()
        let control = Pipe()
        process.standardInput = control
        process.standardOutput = output
        process.terminationHandler = { [weak self] finished in
            DispatchQueue.main.async { [weak self] in
                guard let self, self.child === finished else { return }
                self.child = nil
                self.input = nil
                self.change(self.state == .stopping ? .stopped : .failed)
            }
        }
        do { try process.run() } catch { change(.failed); return }
        child = process
        input = control
        change(.starting)
        DispatchQueue.global().async { [weak self] in
            let data = output.fileHandleForReading.readData(ofLength: ready.count)
            DispatchQueue.main.async { [weak self] in
                guard let self, self.child === process && self.state == .starting else { return }
                if data == ready && process.isRunning { self.change(.ready) }
                else { self.shutdown(failed: true) }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self, weak process] in
            guard let self, let process, self.child === process && self.state == .starting else { return }
            self.shutdown(failed: true)
        }
    }

    public func stop() { shutdown(failed: false) }

    private func shutdown(failed: Bool) {
        guard let process = child, state != .stopping && state != .failing else { return }
        change(failed ? .failing : .stopping)
        input?.fileHandleForWriting.closeFile()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            if self?.child === process && process.isRunning { process.terminate() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            if self?.child === process && process.isRunning { kill(process.processIdentifier, SIGKILL) }
        }
    }
}
