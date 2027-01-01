import XCTest
import ArtificiumDesktop

final class DesktopTests: XCTestCase {
    func testCodingClientRegistrations() throws {
        func entry(_ data: Data) throws -> [String: Any] {
            let json = try JSONSerialization.jsonObject(with: data) as? [String: [String: [String: Any]]]
            return try XCTUnwrap(json?["mcpServers"]?["fixture"])
        }
        let relay = try ServerRegistration(command: "/A é/relay", args: ["", "x y", "a\"b", "a\\b"])
        let code = try entry(relay.claudeCodeProjectJSON(named: "fixture"))
        XCTAssertEqual(code["type"] as? String, "stdio")
        XCTAssertEqual(code["command"] as? String, relay.command)
        XCTAssertEqual(code["args"] as? [String], relay.args)
        XCTAssertNil(try entry(relay.clientJSON(named: "fixture"))["type"])
        XCTAssertThrowsError(try ServerRegistration(command: "/test", args: ["${HOME}"])
            .claudeCodeProjectJSON(named: "fixture"))
        let http = try LoopbackRegistration(port: 8123, path: "/mcp/east", bearerTokenEnvVar: "FIXTURE_TOKEN")
        let endpoint = "http://127.0.0.1:8123/mcp/east"
        XCTAssertEqual(try http.toml(named: "fixture"),
            "[mcp_servers.\"fixture\"]\nurl = \"\(endpoint)\"\nbearer_token_env_var = \"FIXTURE_TOKEN\"\n")
        let config = try entry(http.claudeCodeProjectJSON(named: "fixture"))
        XCTAssertEqual(config["type"] as? String, "http")
        XCTAssertEqual(config["url"] as? String, endpoint)
        XCTAssertEqual(config["headers"] as? [String: String], ["Authorization": "Bearer ${FIXTURE_TOKEN}"])
        XCTAssertNil(config["command"])
        XCTAssertThrowsError(try http.claudeCodeProjectJSON(named: "bad name"))
        XCTAssertThrowsError(try LoopbackRegistration(port: 0, bearerTokenEnvVar: "TOKEN"))
        XCTAssertThrowsError(try LoopbackRegistration(port: 8123, path: "/mcp?x", bearerTokenEnvVar: "TOKEN"))
        XCTAssertThrowsError(try LoopbackRegistration(port: 8123, bearerTokenEnvVar: "TOKEN\n"))
    }

    func testRegistrationAndLock() throws {
        let args = ["", "é with spaces", "\"quoted\"", "a\\b"]
        let result = try ServerRegistration(command: "/Test App/node", args: args)
        let json = try JSONSerialization.jsonObject(with: result.json(named: "Test")) as! [String: [String: Any]]
        XCTAssertEqual(json["Test"]?["args"] as? [String], args)
        XCTAssertThrowsError(try ServerRegistration(command: "node", args: []))
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        var first: ProfileLock? = try ProfileLock(directory: url)
        XCTAssertNotNil(first)
        XCTAssertThrowsError(try ProfileLock(directory: url))
        first = nil
        _ = try ProfileLock(directory: url)
    }

    @MainActor
    func testStopDuringStartupAndLateCallbacks() async throws {
        let owner = ServerSupervisor()
        var previous: UUID?
        for attempt in 0...1 {
            let stopped = expectation(description: "stopped")
            owner.onChange = { if $0 == .stopped { stopped.fulfill() } }
            let stale = previous
            owner.start(executable: URL(fileURLWithPath: "/bin/cat"), arguments: [],
                        directory: FileManager.default.temporaryDirectory, environment: [:])
            let current = try XCTUnwrap(owner.generation)
            previous = current
            if let stale {
                XCTAssertNotEqual(current, stale)
                owner.reportReady(generation: stale)
                XCTAssertFalse(owner.send(Data([1]), generation: stale))
                XCTAssertEqual(owner.state, .starting)
                owner.reportReady(generation: current)
                XCTAssertEqual(owner.state, .ready)
            } else { XCTAssertEqual(attempt, 0) }
            owner.stop()
            owner.reportReady(generation: current)
            XCTAssertEqual(owner.state, .stopping)
            await fulfillment(of: [stopped], timeout: 8)
            XCTAssertNil(owner.pid)
            XCTAssertNil(owner.failure)
        }
        owner.onChange = nil
    }

    @MainActor
    func testLifecycle() async {
        let owner = ServerSupervisor()
        let url = FileManager.default.temporaryDirectory
        let done = expectation(description: "stopped")
        var states = [ServerSupervisor.State]()
        owner.onChange = { state in
            states.append(state)
            if state == .ready { owner.stop() }
            if state == .stopped { done.fulfill() }
        }
        owner.start(executable: URL(fileURLWithPath: "/bin/sh"),
                    arguments: ["-c", "printf ready; /bin/cat"], directory: url,
                    environment: [:], ready: Data("ready".utf8))
        await fulfillment(of: [done], timeout: 8)
        XCTAssertEqual(states, [.starting, .ready, .stopping, .stopped])
        XCTAssertNil(owner.pid)
        let failure = expectation(description: "failed")
        owner.onChange = { if $0 == .failed { failure.fulfill() } }
        owner.start(executable: URL(fileURLWithPath: "/bin/cat"), arguments: [],
                    directory: url, environment: [:], ready: Data([1]), timeout: 0.1)
        await fulfillment(of: [failure], timeout: 8)
        XCTAssertNil(owner.pid)
        owner.onChange = nil
    }
}

extension DesktopTests {
    @MainActor
    func testOwnershipAndSnippets() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let url = dir.appendingPathComponent("app.lock")
        let namespace = "org.artificium.fixture." + UUID().uuidString
        var first = try ApplicationInstance(file: url, namespace: namespace) {}
        XCTAssertNotNil(first)
        XCTAssertNil(try ApplicationInstance(file: url, namespace: namespace) {})
        first = nil
        XCTAssertNotNil(try ApplicationInstance(file: url, namespace: namespace) {})
        let link = dir.appendingPathComponent("link")
        try FileManager.default.createSymbolicLink(at: link, withDestinationURL: url)
        XCTAssertThrowsError(try ApplicationInstance(file: link, namespace: namespace) {})
        let r = try ServerRegistration(command: "/App é/relay", args: [])
        XCTAssertEqual(try r.toml(named: "a.b"), "[mcp_servers.\"a.b\"]\ncommand = \"/App é/relay\"\n")
        XCTAssertTrue(try r.toml(named: "a", omitEmptyArgs: false).contains("args = []"))
        let json = try JSONSerialization.jsonObject(with: r.clientJSON(named: "a")) as! [String: [String: [String: Any]]]
        XCTAssertEqual(json["mcpServers"]?["a"]?["args"] as? [String], [])
    }

    @MainActor
    func testPrivatePipe() async {
        let server = ServerSupervisor()
        let done = expectation(description: "stopped")
        var events = Data()
        server.onOutput = { id, bytes in
            events.append(bytes)
            if events == Data("hello\n".utf8) {
                XCTAssertTrue(server.send(Data("bye\n".utf8), generation: id))
            }
            if events == Data("hello\nbye\n".utf8) { server.stop() }
        }
        server.onChange = { state in
            if state == .stopped { done.fulfill() }
        }
        server.start(executable: URL(fileURLWithPath: "/bin/sh"),
                     arguments: ["-c", "read line; printf re; /bin/sleep 0.05; printf 'ady\\n%s\\n' \"$line\"; /bin/cat"],
                     directory: FileManager.default.temporaryDirectory, environment: [:],
                     ready: Data("ready\n".utf8), startup: Data("hello\n".utf8))
        let id = server.generation!
        XCTAssertFalse(server.send(Data(count: 65537), generation: id))
        await fulfillment(of: [done], timeout: 6)
        XCTAssertNil(server.failure)
        XCTAssertFalse(server.send(Data([1]), generation: id))
        server.onOutput = nil
        server.onChange = nil
    }
}

extension DesktopTests {
    @MainActor
    func testExternalExitRequiresReadyAndCurrentAcknowledgement() async throws {
        let owner = ServerSupervisor()
        let dir = FileManager.default.temporaryDirectory
        var acknowledged: UUID?
        var checks = 0
        owner.confirmsExternalStop = { generation, pid in
            checks += 1
            XCTAssertEqual(pid, owner.pid)
            return acknowledged == generation
        }
        defer { owner.confirmsExternalStop = nil; owner.onChange = nil }
        for (index, code) in [0, 0, 7, 0].enumerated() {
            let finished = expectation(description: "exit")
            owner.onChange = { if $0 == .failed || $0 == .stopped { finished.fulfill() } }
            owner.start(executable: URL(fileURLWithPath: "/bin/sh"),
                        arguments: ["-c", "read command; exit \(code)"], directory: dir,
                        environment: [:], standardError: .nullDevice)
            let id = try XCTUnwrap(owner.generation)
            if index != 3 { owner.reportReady(generation: id) }
            if index != 1 { acknowledged = id } // A stale acknowledgement cannot cover the next child.
            XCTAssertTrue(owner.send(Data("stop\n".utf8), generation: id))
            await fulfillment(of: [finished], timeout: 4)
            XCTAssertEqual(owner.state, index == 0 ? .stopped : .failed)
            XCTAssertEqual(owner.failure, index == 0 ? nil : .exited(Int32(code)))
        }
        XCTAssertEqual(checks, 2)
    }

    @MainActor
    func testCooperativeShutdownKeepsOwnerUntilPendingWriteFinishes() async throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: dir) }
        let owner = ServerSupervisor(shutdown: .cooperative(deadline: 0.1))
        let delayed = expectation(description: "overdue")
        let finished = expectation(description: "stopped")
        var delays = [UUID]()
        owner.onShutdownDelay = { id in delays.append(id); delayed.fulfill() }
        owner.onChange = { if $0 == .stopped || $0 == .failed { finished.fulfill() } }
        let shell = URL(fileURLWithPath: "/bin/sh")
        owner.start(executable: shell,
                    arguments: ["-c", "read item; /bin/cat >/dev/null; /bin/sleep 5.3; echo \"$item\" > receipt"],
                    directory: dir, environment: [:], startup: Data("once\n".utf8))
        let id = try XCTUnwrap(owner.generation)
        let pid = try XCTUnwrap(owner.pid)
        owner.reportReady(generation: id)
        owner.stop()
        await fulfillment(of: [delayed], timeout: 3)
        owner.stop()
        owner.start(executable: shell, arguments: ["-c", "exit 9"], directory: dir, environment: [:])
        XCTAssertEqual(owner.state, .stopping)
        XCTAssertEqual(owner.pid, pid)
        XCTAssertFalse(owner.send(Data([1]), generation: id))
        await fulfillment(of: [finished], timeout: 10)
        XCTAssertEqual(delays, [id])
        XCTAssertEqual(owner.state, .stopped)
        XCTAssertNil(owner.failure)
        XCTAssertEqual(try String(contentsOf: dir.appendingPathComponent("receipt"), encoding: .utf8), "once\n")
    }

    @MainActor
    func testCooperativeFailureAndInvalidDeadline() async {
        let dir = FileManager.default.temporaryDirectory
        let shell = URL(fileURLWithPath: "/bin/sh")
        for deadline in [0, -1, .infinity, Double.nan] {
            let owner = ServerSupervisor(shutdown: .cooperative(deadline: deadline))
            owner.start(executable: shell, arguments: [], directory: dir, environment: [:])
            XCTAssertEqual(owner.failure, .configuration)
            XCTAssertNil(owner.pid)
        }
        let owner = ServerSupervisor(shutdown: .cooperative(deadline: 4))
        let done = expectation(description: "failed")
        owner.onChange = { if $0 == .failed { done.fulfill() } }
        owner.start(executable: shell, arguments: ["-c", "/bin/cat >/dev/null; exit 8"],
                    directory: dir, environment: [:])
        owner.stop()
        await fulfillment(of: [done], timeout: 3)
        XCTAssertEqual(owner.failure, .exited(8))
    }
}
