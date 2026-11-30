// LoopStack's widget: one widget, configured by long-press → Edit Widget.
// Shared by the Mac app (a native WidgetKit extension in LoopStack.app) and the
// phone (the same source in the iOS app's widget extension).
import WidgetKit
import SwiftUI

struct LoopStackGlance: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: Shared.kind, intent: LoopStackConfig.self, provider: GlanceProvider()) { entry in
            GlanceView(entry: entry)
        }
        .configurationDisplayName("LoopStack glance")
        .description("Your glucose, how old it is, and one extra you choose. It reads; it never changes Loop.")
        .supportedFamilies(families)
    }

    private var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline]
        #else
        [.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge]
        #endif
    }
}

@main
struct LoopStackWidgets: WidgetBundle {
    var body: some Widget { LoopStackGlance() }
}
