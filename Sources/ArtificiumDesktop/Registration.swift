import Foundation
import Darwin

public struct ServerRegistration: Encodable, Equatable {
    public let command: String
    public let args: [String]

    public init(command: String, args: [String]) throws {
        guard command.hasPrefix("/"), !([command] + args).contains(where: { $0.utf8.contains(0) })
        else { throw CocoaError(.fileWriteInvalidFileName) }
        self.command = command
        self.args = args
    }

    public func json(named name: String) throws -> Data {
        guard !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { throw CocoaError(.fileWriteInvalidFileName) }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return try encoder.encode([name: self])
    }
}

/// Retain for the lifetime of the profile's owner.
public final class ProfileLock {
    public enum Failure: Error { case occupied }
    private let descriptor: Int32
    public init(directory: URL) throws {
        let path = directory.path
        if mkdir(path, 0o700) != 0 && errno != EEXIST { throw CocoaError(.fileWriteNoPermission) }
        let fd = open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
        var info = stat()
        guard fd >= 0, fstat(fd, &info) == 0, info.st_uid == getuid(),
              info.st_mode & 0o077 == 0 else {
            if fd >= 0 { close(fd) }
            throw CocoaError(.fileWriteNoPermission)
        }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0 else {
            let occupied = errno == EWOULDBLOCK
            close(fd)
            if occupied { throw Failure.occupied }
            throw CocoaError(.fileLocking)
        }
        descriptor = fd
    }

    deinit { close(descriptor) }
}

private func tomlQuote(_ value: String) throws -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.withoutEscapingSlashes]
    return String(decoding: try encoder.encode(value), as: UTF8.self)
        .replacingOccurrences(of: "\u{7f}", with: "\\u007F")
}

private func codeProject(name: String, configuration: [String: Any]) throws -> Data {
    guard name.range(of: #"\A[A-Za-z0-9_-]+\z"#, options: .regularExpression) != nil
    else { throw CocoaError(.fileWriteInvalidFileName) }
    return try JSONSerialization.data(withJSONObject: ["mcpServers": [name: configuration]],
                                       options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
}

public extension ServerRegistration {
    func clientJSON(named name: String) throws -> Data {
        guard !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { throw CocoaError(.fileWriteInvalidFileName) }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return try encoder.encode(["mcpServers": [name: self]])
    }

    func toml(named name: String, omitEmptyArgs: Bool = true) throws -> String {
        guard !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { throw CocoaError(.fileWriteInvalidFileName) }
        var snippet = try "[mcp_servers." + tomlQuote(name) + "]\ncommand = " + tomlQuote(command) + "\n"
        if !args.isEmpty || !omitEmptyArgs {
            snippet += "args = [" + (try args.map(tomlQuote)).joined(separator: ", ") + "]\n"
        }
        return snippet
    }

    /// Claude Code expands environment references even in literal paths and arguments.
    func claudeCodeProjectJSON(named name: String) throws -> Data {
        guard !([command] + args).contains(where: { $0.contains("${") })
        else { throw CocoaError(.fileWriteInvalidFileName) }
        return try codeProject(name: name, configuration: ["type": "stdio", "command": command, "args": args])
    }
}

/// Copy-only Streamable HTTP snippets. The caller supplies a variable name, never a credential.
public struct LoopbackRegistration {
    private let endpoint: String
    private let variable: String

    public init(port: Int, path: String = "/mcp", bearerTokenEnvVar: String) throws {
        guard (1...65535).contains(port),
              path.range(of: #"\A/[A-Za-z0-9_/-]+\z"#, options: .regularExpression) != nil,
              bearerTokenEnvVar.range(of: #"\A[A-Za-z_][A-Za-z0-9_]*\z"#, options: .regularExpression) != nil
        else { throw CocoaError(.fileWriteInvalidFileName) }
        endpoint = "http://127.0.0.1:\(port)\(path)"
        variable = bearerTokenEnvVar
    }

    public func toml(named name: String) throws -> String {
        guard !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { throw CocoaError(.fileWriteInvalidFileName) }
        return try "[mcp_servers." + tomlQuote(name) + "]\nurl = " + tomlQuote(endpoint)
            + "\nbearer_token_env_var = " + tomlQuote(variable) + "\n"
    }

    public func claudeCodeProjectJSON(named name: String) throws -> Data {
        try codeProject(name: name, configuration: [
            "type": "http", "url": endpoint,
            "headers": ["Authorization": "Bearer ${\(variable)}"]
        ])
    }
}

/// The caller supplies an app-specific notification namespace. A second launch
/// returns nil after requesting activation. Storage and locking errors throw.
@MainActor
public final class ApplicationInstance {
    private let file: FileHandle
    private let observer: NSObjectProtocol

    public init?(file url: URL, namespace: String, reopen: @escaping () -> Void) throws {
        let directory = url.deletingLastPathComponent()
        if mkdir(directory.path, 0o700) != 0 && errno != EEXIST { throw CocoaError(.fileWriteNoPermission) }
        let parent = open(directory.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
        guard parent >= 0 else { throw CocoaError(.fileReadNoPermission) }
        defer { close(parent) }
        var info = stat()
        guard fstat(parent, &info) == 0, info.st_uid == getuid(), info.st_mode & 0o077 == 0,
              !namespace.isEmpty else { throw CocoaError(.fileReadNoPermission) }
        let fd = openat(parent, url.lastPathComponent, O_RDWR | O_CREAT | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK, 0o600)
        guard fd >= 0 else { throw CocoaError(.fileWriteNoPermission) }
        file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        guard fstat(fd, &info) == 0, info.st_mode & S_IFMT == S_IFREG, info.st_nlink == 1,
              info.st_uid == getuid(), info.st_mode & 0o077 == 0 else { throw CocoaError(.fileReadNoPermission) }
        let name = Notification.Name("\(namespace).\(info.st_dev).\(info.st_ino)")
        let center = DistributedNotificationCenter.default()
        observer = center.addObserver(forName: name, object: nil, queue: .main) { _ in reopen() }
        if flock(fd, LOCK_EX | LOCK_NB) != 0 {
            let occupied = errno == EWOULDBLOCK
            center.removeObserver(observer)
            guard occupied else { throw CocoaError(.fileLocking) }
            center.postNotificationName(name, object: nil, userInfo: nil, deliverImmediately: true)
            return nil
        }
    }

    deinit { DistributedNotificationCenter.default().removeObserver(observer) }
}
