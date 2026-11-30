// The timeline. WidgetKit won't reload a widget every 5 minutes, so the widget
// never pretends to be live: it lays out one entry a minute for the next hour,
// and each entry works out its own age and greying from the reading's own time
// (DM-1: over 15 minutes the number greys and says so).
import WidgetKit
import SwiftUI

struct GlanceEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot?
    let config: LoopStackConfig
}

struct GlanceProvider: AppIntentTimelineProvider {
    typealias Entry = GlanceEntry
    typealias Intent = LoopStackConfig

    func placeholder(in context: Context) -> GlanceEntry {
        GlanceEntry(date: Date(), snapshot: .sample(), config: LoopStackConfig())
    }

    func snapshot(for configuration: LoopStackConfig, in context: Context) async -> GlanceEntry {
        GlanceEntry(date: Date(), snapshot: context.isPreview ? .sample() : (WidgetSnapshot.load() ?? .sample()), config: configuration)
    }

    func timeline(for configuration: LoopStackConfig, in context: Context) async -> Timeline<GlanceEntry> {
        let snap = WidgetSnapshot.load()
        let now = Date()
        let entries = (0...60).map { GlanceEntry(date: now.addingTimeInterval(Double($0) * 60), snapshot: snap, config: configuration) }
        return Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60)))
    }
}
