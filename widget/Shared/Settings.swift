// The widget's settings: long-press the widget, then Edit Widget.
// Defaults are the first listed. Nothing here changes Loop (SAFE-3).
import AppIntents
import WidgetKit

enum GraphWindow: String, AppEnum {
    case h3, h1, h6, h12, h24
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Graph window"
    static var caseDisplayRepresentations: [GraphWindow: DisplayRepresentation] = [
        .h1: "1 hour", .h3: "3 hours", .h6: "6 hours", .h12: "12 hours", .h24: "24 hours",
    ]
    var hours: Double { switch self { case .h1: 1; case .h3: 3; case .h6: 6; case .h12: 12; case .h24: 24 } }
}

enum NumberSize: String, AppEnum {
    case standard, large
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Number size"
    static var caseDisplayRepresentations: [NumberSize: DisplayRepresentation] = [
        .standard: "Standard", .large: "Large (drops the graph on small)",
    ]
}

enum ExtraPanel: String, AppEnum {
    case activeInsulinCarbs, timeInRangeToday, siteDay, loopSettingsNow, nothing
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Show with glucose"
    static var caseDisplayRepresentations: [ExtraPanel: DisplayRepresentation] = [
        .activeInsulinCarbs: "Active insulin and carbs", .timeInRangeToday: "Time in range today",
        .siteDay: "Site day", .loopSettingsNow: "Loop settings now", .nothing: "Nothing",
    ]
}

enum NightMode: String, AppEnum {
    case off, dimAtNight, alwaysDim
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Night"
    static var caseDisplayRepresentations: [NightMode: DisplayRepresentation] = [
        .off: "Off", .dimAtNight: "Dim 10pm–6am", .alwaysDim: "Always dim",
    ]
}

enum UnitChoice: String, AppEnum {
    case followApp, mgdl, mmol
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Units"
    static var caseDisplayRepresentations: [UnitChoice: DisplayRepresentation] = [
        .followApp: "Follow the app", .mgdl: "mg/dL", .mmol: "mmol/L",
    ]
}

struct LoopStackConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "LoopStack glance"
    static var description = IntentDescription("Choose what your glance shows. It reads; it never changes Loop.")

    @Parameter(title: "Graph window", default: .h3) var window: GraphWindow
    @Parameter(title: "Number size", default: .standard) var size: NumberSize
    @Parameter(title: "Colour the number by range", default: true) var rangeColor: Bool
    @Parameter(title: "Show with glucose", default: .activeInsulinCarbs) var extra: ExtraPanel
    @Parameter(title: "Night", default: .off) var night: NightMode
    @Parameter(title: "Units", default: .followApp) var units: UnitChoice
}
