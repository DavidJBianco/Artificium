import AppKit

// Draw the examples' icons directly at each required resolution.
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let lucerna = CommandLine.arguments[2] == "Lucerna"
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let n = size * scale
        let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)
        let factor = CGFloat(n) / 100
        NSGraphicsContext.current!.cgContext.scaleBy(x: factor, y: factor)
        (lucerna ? NSColor.systemIndigo : NSColor.systemTeal).setFill()
        NSBezierPath(roundedRect: NSMakeRect(6, 6, 88, 88), xRadius: 20, yRadius: 20).fill()
        NSColor.white.setFill()
        if lucerna {
            NSBezierPath(ovalIn: NSMakeRect(30, 38, 40, 40)).fill()
            NSRect(x: 39, y: 24, width: 22, height: 7).fill()
        } else {
            for y in [30, 46, 62] { NSRect(x: 25, y: y, width: 50, height: 8).fill() }
        }
        let filename = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try image.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(filename))
    }
}
