// What one entry shows: the reading, its band, its age. All derived from the
// snapshot and the entry's own date, so a stale number can't pass as live.
import SwiftUI

enum BandKind {
    case urgentLow, low, inRange, high, veryHigh

    static func of(_ mgdl: Double, _ b: WidgetSnapshot.Band) -> BandKind {
        if mgdl < b.urgentLow { return .urgentLow }
        if mgdl < b.low { return .low }
        if mgdl <= b.high { return .inRange }
        return mgdl > 250 ? .veryHigh : .high
    }
    /// The word carries the meaning; colour only reinforces it (VIS-5).
    var word: String {
        switch self { case .urgentLow: "Urgent low"; case .low: "Low"; case .inRange: "In range"; case .high: "High"; case .veryHigh: "Very high" }
    }
    /// Text-safe range inks, AA on the widget's light and dark grounds.
    var ink: Color {
        switch self {
        case .urgentLow, .low: .dyn(0xC0392B, 0xFF8A80)
        case .inRange: .dyn(0x2E7D32, 0x7BD67B)
        case .high: .dyn(0x8A5A00, 0xF0B429)
        case .veryHigh: .dyn(0xB35A0F, 0xF59E4B)
        }
    }
    /// The dots on the graph, the same hues as the app's range tokens.
    var dot: Color {
        switch self {
        case .urgentLow: .rgb(0xC0392B)
        case .low: .rgb(0xFC5E5E)
        case .inRange: .rgb(0x5CC25C)
        case .high: .rgb(0xF0B429)
        case .veryHigh: .rgb(0xE07B1F)
        }
    }
}

struct Reading {
    let snap: WidgetSnapshot
    let now: Date
    let config: LoopStackConfig

    var glucose: WidgetSnapshot.Glucose? { snap.glucose }
    var ageMin: Int { glucose.map { max(0, Int((now.timeIntervalSince1970 * 1000 - $0.at) / 60_000)) } ?? 0 }
    var stale: Bool { glucose == nil || Double(ageMin) >= Shared.staleMinutes }
    var band: BandKind? { glucose.map { BandKind.of($0.mgdl, snap.band) } }
    var mmol: Bool {
        switch config.units { case .mmol: true; case .mgdl: false; case .followApp: snap.units == "mmol" }
    }
    var unit: String { mmol ? "mmol/L" : "mg/dL" }

    func format(_ mgdl: Double) -> String { mmol ? String(format: "%.1f", mgdl / 18.0182) : String(format: "%.0f", mgdl) }
    var value: String { glucose.map { format($0.mgdl) } ?? "—" }

    var age: String {
        if ageMin < 1 { return "just now" }
        if ageMin < 60 { return "\(ageMin) min ago" }
        return "\(ageMin / 60)h \(ageMin % 60)m ago"
    }
    var shortAge: String { ageMin < 60 ? "\(ageMin)m" : "\(ageMin / 60)h" }

    /// "In range · 4 min ago", or "Last reading 22 min ago · not live".
    var status: String {
        guard glucose != nil else { return "No reading yet" }
        return stale ? "Last reading \(age) · not live" : "\(band?.word ?? "") · \(age)"
    }
    var numberColor: Color { (config.rangeColor && !stale ? band?.ink : nil) ?? (stale ? .secondary : .primary) }
    var a11y: String {
        guard let g = glucose else { return "LoopStack: no glucose reading yet" }
        return "Glucose \(format(g.mgdl)) \(unit), \(stale ? "last reading \(age), not live" : "\(band?.word ?? ""), \(g.trendLabel), \(age)")"
    }

    var dim: Bool {
        switch config.night {
        case .off: return false
        case .alwaysDim: return true
        case .dimAtNight: let h = Calendar.current.component(.hour, from: now); return h >= 22 || h < 6
        }
    }
}

extension Color {
    static func rgb(_ hex: UInt32) -> Color {
        Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
    static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        #if canImport(UIKit)
        return Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
        #else
        return Color(NSColor(name: nil) { $0.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? NSColor(hex: dark) : NSColor(hex: light) })
        #endif
    }
    static var widgetGround: Color {
        #if canImport(UIKit)
        Color(UIColor.systemBackground)
        #else
        Color(NSColor.windowBackgroundColor)
        #endif
    }
}

#if canImport(UIKit)
import UIKit
extension UIColor {
    convenience init(hex: UInt32) { self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1) }
}
#else
import AppKit
extension NSColor {
    convenience init(hex: UInt32) { self.init(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1) }
}
#endif
