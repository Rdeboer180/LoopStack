// The widget's faces: small, medium, large and extra large, plus the iPhone's
// Lock Screen shapes. Observations only (SAFE-1): it says what glucose is and
// how old that is, never what to do.
import SwiftUI
import WidgetKit

struct GlanceView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View { GlanceFace(entry: entry, family: family) }
}

/// The face for a given family. Split from GlanceView so previews and tests can choose the family.
struct GlanceFace: View {
    let entry: GlanceEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let snap = entry.snapshot ?? .sample(now: entry.date)
        let reading = Reading(snap: snap, now: entry.date, config: entry.config)
        let dim = reading.dim
        Group {
            if entry.snapshot == nil {
                EmptyFace()
            } else {
                face(reading)
            }
        }
        .environment(\.colorScheme, dim ? .dark : scheme)
        .opacity(dim ? 0.72 : 1)
        .containerBackground(for: .widget) { dim ? Color.black : Color.widgetGround }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(reading.a11y)
    }

    @ViewBuilder private func face(_ r: Reading) -> some View {
        switch family {
        case .systemSmall: SmallFace(r: r)
        case .systemMedium: MediumFace(r: r)
        case .systemLarge: LargeFace(r: r, extraLarge: false)
        case .systemExtraLarge: LargeFace(r: r, extraLarge: true)
        #if os(iOS)
        case .accessoryRectangular: RectangularFace(r: r)
        case .accessoryCircular: CircularFace(r: r)
        case .accessoryInline: Text("\(r.value) \(r.stale ? "" : (r.glucose?.trend ?? "")) · \(r.shortAge)")
        #endif
        default: SmallFace(r: r)
        }
    }
}

// MARK: - the number

struct NumberBlock: View {
    let r: Reading
    var big = false
    var showUnit = true

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(r.value)
                    .font(.system(size: big ? 58 : 40, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .foregroundStyle(r.numberColor)
                if !r.stale, let t = r.glucose?.trend {
                    Text(t).font(.system(size: big ? 28 : 20, weight: .semibold)).foregroundStyle(r.numberColor)
                }
            }
            if showUnit { Text(r.unit).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary) }
            Text(r.status)
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(r.stale ? Color.secondary : Color.primary.opacity(0.8))
                .lineLimit(2)
                .minimumScaleFactor(0.85)
        }
    }
}

struct SampleTag: View {
    let r: Reading
    var body: some View {
        if r.snap.sample { Text("Sample data").font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary) }
    }
}

// MARK: - the sizes

struct SmallFace: View {
    let r: Reading
    var body: some View {
        let big = r.config.size == .large
        VStack(alignment: .leading, spacing: 6) {
            NumberBlock(r: r, big: big)
            if !big {
                GlanceChart(reading: r, hours: min(r.config.window.hours, 3), edgeLabels: false).frame(minHeight: 28)
            } else { Spacer(minLength: 0) }
            SampleTag(r: r)
        }
    }
}

struct MediumFace: View {
    let r: Reading
    var body: some View {
        let big = r.config.size == .large
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                NumberBlock(r: r, big: big)
                Spacer(minLength: 0)
                ExtraLine(r: r)
                SampleTag(r: r)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            GlanceChart(reading: r, hours: r.config.window.hours).frame(maxWidth: .infinity)
        }
    }
}

struct LargeFace: View {
    let r: Reading
    let extraLarge: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                NumberBlock(r: r, big: r.config.size == .large)
                Spacer()
                SampleTag(r: r)
            }
            GlanceChart(reading: r, hours: r.config.window.hours).frame(minHeight: 80)
            Divider()
            ExtraPanelView(r: r, wide: extraLarge)
        }
    }
}

// MARK: - the extra

struct ExtraLine: View {
    let r: Reading
    var body: some View {
        switch r.config.extra {
        case .nothing: EmptyView()
        case .activeInsulinCarbs:
            Text(activeText(r)).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        case .timeInRangeToday:
            Text(r.snap.tirToday.map { "\(Int($0.inRangePct.rounded()))% in range today" } ?? "Time in range: not enough readings today")
                .font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
        case .siteDay:
            Text(r.snap.siteDay?.currentDay.map { "Site day \($0)" } ?? "Site day: not recorded")
                .font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
        case .loopSettingsNow:
            Text(loopLine(r)).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

func activeText(_ r: Reading) -> String {
    let i = r.snap.activeInsulinU.map { String(format: "%.1f U active insulin", $0) }
    let c = r.snap.activeCarbsG.map { String(format: "%.0f g active carbs", $0) }
    let parts = [i, c].compactMap { $0 }
    return parts.isEmpty ? "Active insulin and carbs: not available" : parts.joined(separator: " · ")
}

func loopLine(_ r: Reading) -> String {
    guard let l = r.snap.loopNow else { return "Loop settings: not available" }
    var parts: [String] = []
    if let t = l.target { parts.append("Target \(t)") }
    if let s = l.sensitivity { parts.append("Sensitivity \(Int(s))") }
    if let c = l.carbRatio { parts.append("Carb ratio \(Int(c))") }
    return parts.isEmpty ? "Loop settings: not available" : parts.joined(separator: " · ")
}

struct ExtraPanelView: View {
    let r: Reading
    let wide: Bool

    var body: some View {
        switch r.config.extra {
        case .nothing:
            EmptyView()
        case .activeInsulinCarbs:
            Stat(label: "Right now", text: activeText(r))
        case .timeInRangeToday:
            Stat(label: "Today so far", text: r.snap.tirToday.map { "\(Int($0.inRangePct.rounded()))% in range · \($0.readings) readings" } ?? "Not enough readings yet")
        case .loopSettingsNow:
            Stat(label: "Loop, this hour (read only)", text: loopLine(r))
        case .siteDay:
            SiteDayPanel(r: r)
        }
    }
}

struct Stat: View {
    let label: String
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label.uppercased()).font(.system(size: 9, weight: .semibold)).tracking(0.5).foregroundStyle(.secondary)
            Text(text).font(.system(size: 13, weight: .medium)).lineLimit(2).minimumScaleFactor(0.85)
        }
    }
}

/// Day 1, 2, 3 on one locked 0–100% scale; "not enough yet" is drawn as missing, not zero (VIS-3, VIS-4).
struct SiteDayPanel: View {
    let r: Reading
    var body: some View {
        if let s = r.snap.siteDay {
            VStack(alignment: .leading, spacing: 6) {
                Stat(label: s.currentDay.map { "Site day \($0)" } ?? "Site day", text: s.verdict)
                HStack(alignment: .bottom, spacing: 10) {
                    ForEach(Array(s.buckets.enumerated()), id: \.offset) { _, b in
                        VStack(spacing: 2) {
                            Text(b.readable && b.pct != nil ? "\(Int(b.pct!.rounded()))%" : "—").font(.system(size: 10, weight: .semibold))
                            ZStack(alignment: .bottom) {
                                RoundedRectangle(cornerRadius: 3).fill(Color.gray.opacity(0.18)).frame(width: 22, height: 36)
                                if b.readable, let p = b.pct {
                                    RoundedRectangle(cornerRadius: 3).fill(Color.rgb(0x5CC25C)).frame(width: 22, height: 36 * CGFloat(p / 100))
                                }
                            }
                            Text(b.label).font(.system(size: 9, weight: .medium)).foregroundStyle(.secondary)
                        }
                    }
                }
            }
        } else {
            Stat(label: "Site day", text: "Not recorded. Pod and site changes logged in Loop show here.")
        }
    }
}

struct EmptyFace: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("LoopStack").font(.system(size: 13, weight: .semibold))
            Text("Open LoopStack once to connect your data. This widget only reads it.")
                .font(.system(size: 12)).foregroundStyle(.secondary)
        }
    }
}

#if os(iOS)
struct RectangularFace: View {
    let r: Reading
    var body: some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(r.value).font(.system(size: 26, weight: .semibold, design: .rounded)).monospacedDigit()
                    if !r.stale, let t = r.glucose?.trend { Text(t).font(.system(size: 16, weight: .semibold)) }
                }
                Text(r.stale ? "Not live · \(r.shortAge)" : "\(r.band?.word ?? "") · \(r.shortAge)").font(.system(size: 10, weight: .medium))
            }
            GlanceChart(reading: r, hours: min(r.config.window.hours, 3), edgeLabels: false)
        }
    }
}

struct CircularFace: View {
    let r: Reading
    var body: some View {
        VStack(spacing: 0) {
            Text(r.value).font(.system(size: 20, weight: .semibold, design: .rounded)).monospacedDigit().minimumScaleFactor(0.6)
            Text(r.stale ? r.shortAge : (r.glucose?.trend ?? "")).font(.system(size: 11, weight: .medium))
        }
    }
}
#endif
