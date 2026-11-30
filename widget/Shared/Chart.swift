// The graph: Loop-style dots on one locked 40–300 scale (VIS-1), the target
// band shaded (DM-2). The right edge is "now": time with no reading stays empty
// (VIS-4), so a stale widget shows its gap instead of hiding it.
import SwiftUI

struct GlanceChart: View {
    let reading: Reading
    let hours: Double
    var edgeLabels = true

    private let lo = 40.0, hi = 300.0

    var body: some View {
        VStack(spacing: 2) {
            GeometryReader { geo in
                let w = geo.size.width, h = geo.size.height
                let t1 = reading.now.timeIntervalSince1970 * 1000
                let t0 = t1 - hours * 3_600_000
                let b = reading.snap.band
                let r: CGFloat = hours <= 3 ? 2.3 : (hours <= 6 ? 1.9 : 1.4)
                let paths = dotPaths(t0: t0, t1: t1, w: w, h: h, r: r)
                ZStack {
                    Rectangle().fill(Color.rgb(0x5CC25C).opacity(0.14))
                        .frame(width: w, height: max(1, y(b.low, h) - y(b.high, h)))
                        .position(x: w / 2, y: (y(b.low, h) + y(b.high, h)) / 2)
                    ForEach(Array(paths.enumerated()), id: \.offset) { _, item in
                        item.path.fill(item.color)
                    }
                }
            }
            if edgeLabels {
                HStack {
                    Text(hours >= 24 ? "24h ago" : "\(Int(hours))h ago")
                    Spacer()
                    Text("now")
                }
                .font(.system(size: 9, weight: .medium))
                .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Glucose graph, last \(Int(hours)) hours, target band shaded")
    }

    private func y(_ g: Double, _ h: CGFloat) -> CGFloat {
        h - CGFloat((min(max(g, lo), hi) - lo) / (hi - lo)) * h
    }

    private func dotPaths(t0: Double, t1: Double, w: CGFloat, h: CGFloat, r: CGFloat) -> [(path: Path, color: Color)] {
        var buckets: [BandKind: Path] = [:]
        for p in reading.snap.points where p.count == 2 && p[0] >= t0 && p[0] <= t1 {
            let kind = BandKind.of(p[1], reading.snap.band)
            let x = CGFloat((p[0] - t0) / (t1 - t0)) * w
            buckets[kind, default: Path()].addEllipse(in: CGRect(x: x - r, y: y(p[1], h) - r, width: r * 2, height: r * 2))
        }
        let order: [BandKind] = [.inRange, .high, .veryHigh, .low, .urgentLow]
        return order.compactMap { k in buckets[k].map { (path: $0, color: reading.stale ? Color.gray.opacity(0.7) : k.dot) } }
    }
}

extension BandKind: Hashable {}
