import Foundation

// Compile against the exact registration source from the build dependency.
@main
struct RegistrationCheck {
    static func main() throws {
        let name = "fixture"
        let http = try LoopbackRegistration(port: 8123, path: "/mcp/east", bearerTokenEnvVar: "FIXTURE_TOKEN")
        var samples: [[String: String]] = []
        for command in ["/A \"café\"/relay", "/A \"cafe\u{301}\"/relay"] {
            for args in [[], ["", "é with spaces", "a\"b", "a\\b"], ["${HOME}"]] {
                let item = try ServerRegistration(command: command, args: args)
                var sample = [
                    "codex": try item.toml(named: name),
                    "claude-desktop": String(decoding: try item.clientJSON(named: name), as: UTF8.self)
                ]
                if let bytes = try? item.claudeCodeProjectJSON(named: name) {
                    sample["claude-code"] = String(decoding: bytes, as: UTF8.self)
                }
                samples.append(sample)
            }
        }
        samples.append([
            "codex": try http.toml(named: name),
            "claude-code": String(decoding: try http.claudeCodeProjectJSON(named: name), as: UTF8.self)
        ])
        FileHandle.standardOutput.write(try JSONEncoder().encode(samples))
    }
}
