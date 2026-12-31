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
    private let descriptor: Int32
    public init(directory: URL) throws {
        let path = directory.path
        if mkdir(path, 0o700) != 0 && errno != EEXIST { throw CocoaError(.fileWriteNoPermission) }
        let fd = open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
        var info = stat()
        guard fd >= 0, fstat(fd, &info) == 0, info.st_uid == getuid(),
              info.st_mode & 0o077 == 0, flock(fd, LOCK_EX | LOCK_NB) == 0 else {
            if fd >= 0 { close(fd) }
            throw CocoaError(.fileWriteNoPermission)
        }
        descriptor = fd
    }

    deinit { close(descriptor) }
}
