import XCTest
import ArtificiumDesktop

final class DesktopTests: XCTestCase {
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
