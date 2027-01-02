import SwiftUI

/// A visible setting name with keyboard-accessible explanatory text.
public struct CompanionSettingLabel: View {
    private let title, tip: String
    @State private var showingTip = false

    public init(_ title: String, _ tip: String) {
        self.title = title
        self.tip = tip
    }

    public var body: some View {
        HStack(spacing: 5) {
            Text(verbatim: title).fontWeight(.medium)
            Button { showingTip.toggle() } label: {
                Image(systemName: "info.circle").foregroundStyle(.secondary)
                    .frame(width: 18, height: 18).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help(Text(verbatim: tip))
            .accessibilityLabel("About \(title)")
            .accessibilityHint(Text(verbatim: tip))
            .popover(isPresented: $showingTip) {
                Text(verbatim: tip).frame(width: 245, alignment: .leading)
                    .fixedSize(horizontal: false, vertical: true).padding()
            }
        }
    }
}

/// Presentation only. The host applies and persists its own appearance values.
public struct CompanionAppearanceRow<Choice: Hashable>: View {
    @Binding private var selection: Choice
    private let system, light, dark: Choice

    public init(selection: Binding<Choice>, system: Choice, light: Choice, dark: Choice) {
        _selection = selection
        self.system = system
        self.light = light
        self.dark = dark
    }

    private func option(_ title: String, _ value: Choice, width: CGFloat) -> some View {
        let selected = selection == value
        return Button { selection = value } label: {
            Text(verbatim: title)
                .frame(width: width, height: 25)
                .background(selected ? Color(nsColor: .controlBackgroundColor) : .clear,
                            in: RoundedRectangle(cornerRadius: 6))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    public var body: some View {
        let label = CompanionSettingLabel("Appearance", "System Default follows your computer’s light or dark appearance.")
        // Stable hit targets when selecting a theme changes the window's metrics.
        let control = HStack(spacing: 2) {
            option("System Default", system, width: 124)
            option("Light", light, width: 78)
            option("Dark", dark, width: 78)
        }
        .padding(3)
        .background(.primary.opacity(0.1), in: RoundedRectangle(cornerRadius: 9))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Appearance")
        ViewThatFits(in: .horizontal) {
            HStack { label.fixedSize(); Spacer(); control }
            VStack(alignment: .leading, spacing: 8) { label; control }
        }
    }
}

/// Keep identity, product-specific details and the bundled license action with the app.
public struct CompanionAboutPanel<Header: View, Details: View>: View {
    private let version, build, copyright: String
    private let showLicense: (() -> Void)?
    private let header: Header
    private let details: Details

    public init(version: String, build: String, copyright: String, showLicense: (() -> Void)?,
                @ViewBuilder header: () -> Header, @ViewBuilder details: () -> Details) {
        self.version = version
        self.build = build
        self.copyright = copyright
        self.showLicense = showLicense
        self.header = header()
        self.details = details()
    }

    public var body: some View {
        VStack(spacing: 0) {
            header
            VStack(spacing: 12) {
                Text("Version \(version) · Build \(build)").font(.headline)
                details
                Divider()
                Text(verbatim: copyright)
                if let showLicense {
                    Button("View MIT License", action: showLicense).buttonStyle(.link)
                }
            }
            .multilineTextAlignment(.center)
            .padding(24)
        }
        .frame(width: 440)
        .fixedSize(horizontal: false, vertical: true)
        .textSelection(.enabled)
    }
}

/// Shows a bundled MIT license. The caller owns file access and dismissal.
public struct CompanionLicenseSheet: View {
    private let title, unavailable: String
    private let done: () -> Void
    let displayText: String?

    public init(title: String, text: String?, unavailable: String, done: @escaping () -> Void) {
        self.title = title
        self.unavailable = unavailable
        self.done = done
        self.displayText = text.flatMap(Self.reflow)
    }

    // A standard MIT file starts with a title and one or more credit lines.
    // Preserve those lines. Only join hard wraps in the following prose.
    private static func reflow(_ source: String) -> String? {
        let lines = source.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }
        let blocks = lines.split(separator: "")
        guard let first = blocks.first else { return nil }
        guard first.first == "MIT License" else { return source }
        return blocks.enumerated().map { index, block in
            block.joined(separator: index < 2 ? "\n" : " ")
        }.joined(separator: "\n\n")
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(verbatim: title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
            ScrollView {
                Group {
                    if let displayText {
                        Text(verbatim: displayText)
                    } else {
                        Label(unavailable, systemImage: "exclamationmark.triangle")
                    }
                }
                .font(.body)
                .lineSpacing(2)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.trailing, 16)
                .textSelection(.enabled)
            }
            HStack {
                Spacer()
                Button("Done", action: done).keyboardShortcut(.cancelAction)
            }
        }
        .padding(24)
        .frame(width: 500, height: 460)
    }
}

private struct CopyField: View {
    let title, value: String
    let font: Font
    let copy: (String) -> Bool
    @State private var copied: Bool?

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(verbatim: title).font(.headline)
                    Spacer()
                    if let copied {
                        Text(copied ? "Copied" : "Copy failed").font(.callout)
                    }
                    Button { copied = copy(value) } label: {
                        // The picker tint needs to support white text. Use native label
                        // contrast for the glyph on the opposite surface in dark mode.
                        Image(systemName: "doc.on.doc").foregroundStyle(.primary)
                            .frame(width: 26, height: 26).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Copy \(title.lowercased())")
                    .help("Copy \(title.lowercased())")
                }
                Text(verbatim: value).font(font).textSelection(.enabled)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }.padding(.horizontal, 10).padding(.vertical, 6)
        }
        .onChange(of: value) { copied = nil }
        .task(id: copied) {
            guard copied != nil else { return }
            do { try await Task.sleep(for: .seconds(2)) } catch { return }
            copied = nil
        }
    }
}

/// A client picker, application-owned review controls and copyable manual setup.
/// Supply a generated, non-secret registration, never an existing settings file.
public struct CompanionClientPanel<Client: Hashable, Configuration: View>: View {
    @Binding private var selection: Client
    private let clients: [Client]
    private let label: (Client) -> String
    private let busy: Bool
    private let hint, snippet: String?
    private let warning, scope, question, file, instructions: String
    private let copy: (String) -> Bool
    private let configuration: Configuration
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast
    @State private var manual = false

    public init(selection: Binding<Client>, clients: [Client], label: @escaping (Client) -> String,
                busy: Bool, hint: String?, warning: String, scope: String, question: String,
                file: String, instructions: String, snippet: String?, copy: @escaping (String) -> Bool,
                @ViewBuilder configuration: () -> Configuration) {
        _selection = selection
        self.clients = clients
        self.label = label
        self.busy = busy
        self.hint = hint
        self.warning = warning
        self.scope = scope
        self.question = question
        self.file = file
        self.instructions = instructions
        self.snippet = snippet
        self.copy = copy
        self.configuration = configuration()
    }

    private var selector: some View {
        let name = CompanionSettingLabel("AI client", "Choose the app you want to connect. Each app needs its own settings.")
        let picker = Picker("AI client", selection: $selection) {
            ForEach(clients, id: \.self) { client in Text(verbatim: label(client)).tag(client) }
        }.pickerStyle(.segmented).labelsHidden().disabled(busy)
        return ViewThatFits(in: .horizontal) {
            HStack { name.fixedSize(); Spacer(); picker.frame(minWidth: 310) }
            VStack(alignment: .leading, spacing: 8) { name; picker }
        }
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            selector
            if let hint { Text(verbatim: hint) }
            Label { Text(verbatim: warning) } icon: { Image(systemName: "exclamationmark.triangle.fill") }
                .foregroundStyle(contrast == .increased ? Color.primary :
                    scheme == .dark ? .yellow : Color(red: 0.60, green: 0.27, blue: 0.02))
            Text(verbatim: scope).font(.callout)
            configuration
            CopyField(title: "Test question", value: question, font: .body, copy: copy)
            DisclosureGroup("Manual setup", isExpanded: $manual) {
                VStack(alignment: .leading, spacing: 12) {
                    Text(verbatim: instructions)
                    CopyField(title: "File to edit", value: file, font: .callout.monospaced(), copy: copy)
                    if let snippet {
                        CopyField(title: "Settings", value: snippet, font: .callout.monospaced(), copy: copy)
                    }
                }.padding(.top, 8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
