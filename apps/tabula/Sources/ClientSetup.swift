import Foundation
import ArtificiumDesktop

// Tabula edits only its own synthetic client document. Unknown shapes and
// hand edits are conflicts. No real user's client configuration is read.
enum ClientSetup {
    private struct Entry: Codable, Equatable {
        let command: String
        let args: [String]
    }
    private static func snapshot(_ url: URL) throws -> Data? {
        var info = stat()
        guard lstat(url.path, &info) == 0 else {
            if errno == ENOENT { return nil }
            throw CocoaError(.fileReadNoPermission)
        }
        guard info.st_mode & S_IFMT == S_IFREG, info.st_uid == getuid(),
              info.st_nlink == 1, info.st_size <= 65536, info.st_mode & 0o200 != 0
        else { throw CocoaError(.fileReadNoPermission) }
        return try Data(contentsOf: url)
    }

    static func change(profile: URL, registration: ServerRegistration, remove: Bool) throws {
        let url = profile.appendingPathComponent("sample-client.json")
        let previous = try snapshot(url)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        var entries: [String: Entry] = [:]
        if let previous {
            entries = try JSONDecoder().decode([String: Entry].self, from: previous)
            guard try encoder.encode(entries) == previous else { throw CocoaError(.fileReadCorruptFile) }
        }
        let key = "Tabula"
        let value = Entry(command: registration.command, args: registration.args)
        guard entries[key] == nil || entries[key] == value else { throw CocoaError(.fileWriteFileExists) }
        entries[key] = remove ? nil : value
        let result = try encoder.encode(entries)
        if result == previous || (remove && previous == nil) { return }
        guard try snapshot(url) == previous else { throw CocoaError(.fileWriteFileExists) }
        try result.write(to: url, options: .atomic)
        guard try snapshot(url) == result else { throw CocoaError(.fileWriteUnknown) }
    }
}
