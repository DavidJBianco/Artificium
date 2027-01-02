import SwiftUI

public enum CompanionHeaderStyle: Sendable {
    case compact, prominent
}

/// The host supplies the artwork, foreground, background and outer margins.
public struct CompanionHeader: View {
    private let title: String
    private let subtitle: String?
    private let icon: Image
    private let style: CompanionHeaderStyle

    public init(title: String, subtitle: String? = nil, icon: Image, style: CompanionHeaderStyle = .prominent) {
        self.title = title
        self.subtitle = subtitle
        self.icon = icon
        self.style = style
    }

    public var body: some View {
        let compact = style == .compact
        let size: CGFloat = compact ? 36 : 60
        HStack(spacing: compact ? 8 : 12) {
            icon.resizable().interpolation(.high).scaledToFit()
                .frame(width: size, height: size).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: title)
                    .font(.system(compact ? .title3 : .largeTitle, design: .serif, weight: .bold))
                    .accessibilityAddTraits(.isHeader)
                if let subtitle { Text(verbatim: subtitle).font(.body) }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }
}

public enum StatusTone: Sendable {
    case neutral, working, ready, warning, error

    fileprivate var symbol: String {
        switch self {
        case .neutral: "circle"
        case .working: "hourglass"
        case .ready: "checkmark.circle.fill"
        case .warning: "exclamationmark.triangle.fill"
        case .error: "xmark.octagon.fill"
        }
    }

    // Only the redundant symbol uses color. Keep the value in the system label color.
    fileprivate func ink(dark: Bool) -> Color {
        switch self {
        case .neutral, .working: .primary
        case .ready: dark ? .mint : Color(red: 0.02, green: 0.42, blue: 0.26)
        case .warning: dark ? .yellow : Color(red: 0.57, green: 0.31, blue: 0)
        case .error: dark ? Color(red: 1, green: 0.5, blue: 0.48) : Color(red: 0.72, green: 0.09, blue: 0.13)
        }
    }
}

/// Describe one observable condition. The text must convey its full meaning without the symbol.
public struct CompanionStatusRow: View {
    private let title: String
    private let value: String
    private let tone: StatusTone
    private let detail: String?
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityDifferentiateWithoutColor) private var monochrome

    public init(title: String, value: String, tone: StatusTone, detail: String? = nil) {
        self.title = title
        self.value = value
        self.tone = tone
        self.detail = detail
    }

    public var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: tone.symbol)
                .foregroundStyle(monochrome || contrast == .increased ? Color.primary : tone.ink(dark: scheme == .dark))
                .frame(width: 18).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                field(title, value)
                if let detail { Text(verbatim: detail) }
            }
        }
        .foregroundStyle(.primary)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
    }
}

// Prefer one line only when both labels fit at their intrinsic widths.
private func field(_ name: String, _ value: String) -> some View {
    let label = Text(verbatim: name).fontWeight(.medium)
    let content = Text(verbatim: value)
    return ViewThatFits(in: .horizontal) {
        HStack(spacing: 12) { label.fixedSize(); Spacer(minLength: 0); content.fixedSize() }
        VStack(alignment: .leading, spacing: 4) { label; content }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
}

/// A read-only description. Pass display-safe strings from the same review as the proposed change.
public struct ClientReviewSummary: View {
    private let client, scope, transport, destination, change: String
    private let risk: String?

    public init(client: String, scope: String, transport: String, destination: String, change: String, risk: String? = nil) {
        self.client = client
        self.scope = scope
        self.transport = transport
        self.destination = destination
        self.change = change
        self.risk = risk
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            field("Client", client)
            field("Scope", scope)
            field("Transport", transport)
            field("Destination", destination)
            field("Change", change)
            if let risk {
                CompanionStatusRow(title: "Warning", value: risk, tone: .warning)
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .textSelection(.enabled)
    }
}
