// Snapshot: what the app last wrote for the widget. One small JSON file in the
// shared App Group container, written by the Mac app (desktop/electron/widget.cjs)
// or the phone (ios/App/App/LoopStackWidgetPlugin.swift) and read here. The
// widget never talks to Nightscout, Health or Loop itself. Read only: nothing
// here writes to a pump, pod, CGM or Loop (SAFE-3).
import Foundation

enum Shared {
    #if os(macOS)
    // macOS group IDs start with the Team ID, so no portal registration is needed.
    static let group = "L48NRSTM9T.group.com.ryandeboer.loopstack"
    #else
    static let group = "group.com.ryandeboer.loopstack"
    #endif
    static let fileName = "loopstack-widget.json"
    static let kind = "LoopStackGlance"
    /// DM-1: a reading older than this greys out and says so.
    static let staleMinutes = 15.0
}

struct WidgetSnapshot: Codable, Equatable {
    struct Band: Codable, Equatable { var low: Double; var high: Double; var urgentLow: Double }
    struct Glucose: Codable, Equatable { var mgdl: Double; var trend: String; var trendLabel: String; var at: Double }
    struct TimeInRange: Codable, Equatable { var inRangePct: Double; var readings: Int }
    struct SiteBucket: Codable, Equatable { var label: String; var pct: Double?; var readable: Bool }
    struct SiteDay: Codable, Equatable { var currentDay: Int?; var verdict: String; var sites: Int; var buckets: [SiteBucket] }
    struct LoopNow: Codable, Equatable { var target: String?; var sensitivity: Double?; var carbRatio: Double?; var basal: Double? }

    var v: Int
    /// Epoch milliseconds, like every time in this file.
    var writtenAt: Double
    var sample: Bool
    /// "mgdl" or "mmol": the app's own setting.
    var units: String
    var band: Band
    var glucose: Glucose?
    /// [epoch ms, mg/dL], the last 24 hours.
    var points: [[Double]]
    var activeInsulinU: Double?
    var activeCarbsG: Double?
    var tirToday: TimeInRange?
    var siteDay: SiteDay?
    var loopNow: LoopNow?
}

extension WidgetSnapshot {
    static func load() -> WidgetSnapshot? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Shared.group),
              let data = try? Data(contentsOf: root.appendingPathComponent(Shared.fileName)),
              let snap = try? JSONDecoder().decode(WidgetSnapshot.self, from: data), snap.v == 1 else { return nil }
        return snap
    }

    /// Made-up numbers for the widget gallery and previews. Labelled in the widget as sample.
    static func sample(now: Date = Date()) -> WidgetSnapshot {
        let end = now.timeIntervalSince1970 * 1000 - 120_000
        let pts: [[Double]] = (0..<288).map { i in
            let t = end - Double(287 - i) * 300_000
            let h = Double(i) / 12.0
            let g = 128 + 38 * sin(h / 3.2) + 14 * sin(h * 1.7) - (i > 270 ? Double(i - 270) * 1.4 : 0)
            return [t, (g).rounded()]
        }
        return WidgetSnapshot(
            v: 1, writtenAt: now.timeIntervalSince1970 * 1000, sample: true, units: "mgdl",
            band: .init(low: 70, high: 180, urgentLow: 54),
            glucose: .init(mgdl: pts.last![1], trend: "↘", trendLabel: "falling slowly", at: end),
            points: pts, activeInsulinU: 1.4, activeCarbsG: 22,
            tirToday: .init(inRangePct: 74, readings: 210),
            siteDay: .init(currentDay: 3, verdict: "Day 3 of your sites ran 14 points lower in range than day 2, across your last 10 sites.", sites: 10,
                           buckets: [.init(label: "Day 1", pct: 86, readable: true), .init(label: "Day 2", pct: 92, readable: true), .init(label: "Day 3", pct: 78, readable: true)]),
            loopNow: .init(target: "100–110", sensitivity: 45, carbRatio: 10, basal: 0.9)
        )
    }
}
