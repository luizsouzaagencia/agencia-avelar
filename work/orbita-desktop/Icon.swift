import AppKit

let path = CommandLine.arguments[1]
let side = 1024
let canvas = NSImage(size: NSSize(width: side, height: side), flipped: false) { _ in
    let square = NSBezierPath(roundedRect: NSRect(x: 75, y: 75, width: 874, height: 874),
                              xRadius: 196, yRadius: 196)
    let background = NSColor(srgbRed: 17/255, green: 20/255, blue: 32/255, alpha: 1)
    background.setFill()
    square.fill()
    let lavender = NSColor(srgbRed: 178/255, green: 186/255, blue: 1, alpha: 1)
    lavender.setStroke()
    let planet = NSBezierPath(ovalIn: NSRect(x: 287, y: 287, width: 450, height: 450))
    planet.lineWidth = 31
    planet.stroke()
    let ring = NSBezierPath(ovalIn: NSRect(x: -353, y: -83, width: 706, height: 166))
    let orbit = AffineTransform(translationByX: 512, byY: 512)
    var rotation = AffineTransform(rotationByDegrees: 40)
    rotation.append(orbit)
    ring.transform(using: rotation)
    ring.lineWidth = 31
    ring.stroke()
    return true
}
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
    bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
canvas.draw(in: NSRect(x: 0, y: 0, width: side, height: side))
NSGraphicsContext.restoreGraphicsState()
try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
