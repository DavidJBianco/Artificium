import AppKit

MainActor.assumeIsolated {
    let shell = ExampleShell(requiresConsent: false, configure: ClientSetup.change)
    let application = NSApplication.shared
    application.setActivationPolicy(.accessory)
    application.delegate = shell
    withExtendedLifetime(shell) { application.run() }
}
