import AppKit

MainActor.assumeIsolated {
    let shell = ExampleShell(requiresConsent: true)
    let application = NSApplication.shared
    application.setActivationPolicy(.accessory)
    application.delegate = shell
    withExtendedLifetime(shell) { application.run() }
}
