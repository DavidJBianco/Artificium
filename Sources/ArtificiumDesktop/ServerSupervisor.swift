import Foundation
import Darwin

/// Owns the child, its stdin lifetime and the bounded delivery of raw stdout chunks.
/// Applications decide how to encode private commands and interpret events.
@MainActor
public final class ServerSupervisor {
    public enum State: String { case stopped, starting, ready, stopping, failing, failed }
    public enum ShutdownPolicy {
        /// Send EOF, then terminate after three seconds and force exit after five.
        case escalating
        /// Send EOF only. Report a slow exit without giving up ownership or allowing restart.
        case cooperative(deadline: TimeInterval)
    }
    public enum Failure: Equatable {
        case configuration, launch, timeout, readiness, control
        case exited(Int32), signalled(Int32)
    }
    public private(set) var state: State = .stopped
    public private(set) var failure: Failure?
    public private(set) var generation: UUID?
    public var pid: Int32? { child?.processIdentifier }
    public var onChange: ((State) -> Void)?
    public var onOutput: ((UUID, Data) -> Void)?
    /// Consulted only after a ready child exits normally with code zero without a local stop.
    /// Check an application-owned stop acknowledgement for this generation and PID.
    public var confirmsExternalStop: ((UUID, Int32) -> Bool)?
    /// Once per overdue cooperative shutdown. The child still owns its resources.
    public var onShutdownDelay: ((UUID) -> Void)?
    private let shutdownPolicy: ShutdownPolicy
    private var child: Process?
    private var input: Pipe?
    private var writes = DispatchQueue(label: "Artificium.control")
    private var queued = 0
    private var marker: Data?

    public init(shutdown: ShutdownPolicy = .escalating) {
        shutdownPolicy = shutdown
    }

    private func change(_ next: State) {
        state = next
        onChange?(next)
    }

    /// A nil marker requires an explicit report from an event decoder or status poll.
    public func start(executable: URL, arguments: [String], directory: URL,
                      environment: [String: String], ready: Data? = nil,
                      startup: Data = Data(), timeout: TimeInterval = 12, standardError: FileHandle? = nil) {
        guard child == nil else { return }
        failure = nil
        if case let .cooperative(deadline) = shutdownPolicy, !deadline.isFinite || deadline <= 0 {
            failure = .configuration
            change(.failed)
            return
        }
        guard ready.map({ (1...4096).contains($0.count) }) ?? true, startup.count <= 65536,
              timeout.isFinite, timeout > 0 else { failure = .configuration; change(.failed); return }
        let process = Process()
        process.executableURL = executable
        process.arguments = arguments
        process.currentDirectoryURL = directory
        process.environment = environment
        let output = Pipe()
        let control = Pipe()
        process.standardInput = control
        process.standardOutput = output
        if let standardError { process.standardError = standardError }
        let id = UUID()
        process.terminationHandler = { [weak self] finished in
            DispatchQueue.main.async { [weak self] in
                guard let self, self.child === finished else { return }
                let code = finished.terminationStatus
                let clean = finished.terminationReason == .exit && code == 0
                var deliberate = self.state == .stopping
                if deliberate, case .cooperative = self.shutdownPolicy {
                    deliberate = clean
                } else if self.state == .ready && clean {
                    deliberate = self.confirmsExternalStop?(id, finished.processIdentifier) == true
                }
                if !deliberate && self.failure == nil {
                    self.failure = finished.terminationReason == .exit ? .exited(code) : .signalled(code)
                }
                self.child = nil
                self.input = nil
                self.generation = nil
                self.change(deliberate ? .stopped : .failed)
            }
        }
        do { try process.run() } catch { failure = .launch; change(.failed); return }
        child = process
        input = control
        marker = ready
        generation = id
        queued = 0
        writes = DispatchQueue(label: "Artificium.control")
        state = .starting
        if !startup.isEmpty { _ = send(startup, generation: id) }
        onChange?(.starting)
        DispatchQueue.global().async { [weak self] in
            // Backpressure the reader instead of enqueuing unbounded callbacks.
            let reader = output.fileHandleForReading
            var buffer = [UInt8](repeating: 0, count: 16384)
            while true {
                let n = Darwin.read(reader.fileDescriptor, &buffer, 16384)
                if n == -1 && errno == EINTR { continue }
                guard n > 0 else { break }
                let part = Data(buffer.prefix(n))
                DispatchQueue.main.sync { self?.receive(part, generation: id) }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
            guard let self, self.generation == id && self.state == .starting else { return }
            self.shutdown(.timeout)
        }
    }

    private func receive(_ bytes: Data, generation id: UUID) {
        guard id == generation, state == .starting || state == .ready else { return }
        var tail = bytes
        if let expected = marker {
            let count = min(bytes.count, expected.count)
            guard bytes.prefix(count) == expected.prefix(count) else { shutdown(.readiness); return }
            tail = Data(bytes.dropFirst(count))
            if count < expected.count {
                marker = Data(expected.dropFirst(count))
                return
            }
            marker = nil
            reportReady(generation: id)
        }
        if !tail.isEmpty && generation == id { onOutput?(id, tail) }
    }

    public func reportReady(generation id: UUID) {
        guard generation == id, marker == nil, state == .starting, child?.isRunning == true else { return }
        change(.ready)
    }

    /// Returns false for stale owners, closed pipes or more than 64 KiB outstanding.
    @discardableResult
    public func send(_ data: Data, generation id: UUID) -> Bool {
        guard id == generation, state == .starting || state == .ready,
              let handle = input?.fileHandleForWriting, !data.isEmpty, data.count <= 65536 - queued else { return false }
        queued += data.count
        writes.async { [weak self] in
            // Block SIGPIPE on this writer while the child can exit during a write.
            var signals = sigset_t()
            sigemptyset(&signals)
            sigaddset(&signals, SIGPIPE)
            var previous = sigset_t()
            pthread_sigmask(SIG_BLOCK, &signals, &previous)
            let success = (try? handle.write(contentsOf: data)) != nil
            if !success && sigismember(&previous, SIGPIPE) == 0 {
                var pending = sigset_t()
                sigpending(&pending)
                if sigismember(&pending, SIGPIPE) != 0 {
                    var received: Int32 = 0
                    sigwait(&signals, &received)
                }
            }
            pthread_sigmask(SIG_SETMASK, &previous, nil)
            DispatchQueue.main.async { [weak self] in
                guard let self, self.generation == id else { return }
                self.queued -= data.count
                if !success { self.shutdown(.control) }
            }
        }
        return true
    }

    public func stop() { shutdown(nil) }

    private func shutdown(_ reason: Failure?) {
        guard let process = child, state != .stopping && state != .failing else { return }
        failure = reason
        change(reason == nil ? .stopping : .failing)
        if let handle = input?.fileHandleForWriting { writes.async { try? handle.close() } }
        if case let .cooperative(deadline) = shutdownPolicy {
            DispatchQueue.main.asyncAfter(deadline: .now() + deadline) { [weak self, weak process] in
                guard let self, let process, self.child === process, process.isRunning,
                      let id = self.generation else { return }
                self.onShutdownDelay?(id)
            }
            return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            if self?.child === process && process.isRunning { process.terminate() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            if self?.child === process && process.isRunning { kill(process.processIdentifier, SIGKILL) }
        }
    }
}
