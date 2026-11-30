# LoopStack widget for the Mac desktop

Nov 29, 2026. Idea 3 from the Gluroo community read ("Your glance, your size").

**Status (Nov 29):** built both ways. One shared SwiftUI source set, `widget/Shared`, compiles into a native Mac extension (`widget/mac`, embedded into LoopStack.app by `desktop/scripts/embed-widget.cjs`) and an iPhone extension (`ios/App/Widget`, with Lock Screen shapes). The Mac app writes `loopstack-widget.json` into the group folder `L48NRSTM9T.group.com.ryandeboer.loopstack` (`desktop/electron/widget.cjs`); the phone writes it through `LoopStackWidgetPlugin` into `group.com.ryandeboer.loopstack`. iPhone build 37 went to TestFlight. Not yet checked on a real desktop or Home Screen: adding the widget from the gallery.

## What people asked for

From the Gluroo user group, Nov 29:

- A Mac desktop widget "like the Stocks widget" for at-a-glance numbers while working.
- A smaller widget with a 60–90 minute graph; a time axis of 12 or 24 hours.
- A text size they choose (zoomed phones cut the number off).
- The number coloured by range, the way watch faces do it.
- A bedside view to check at night.
- Most widget posts were about trust: a widget that stopped updating or showed a 25-minute-old number as if it were live.

## The design call: honest age beats fast refresh

WidgetKit limits how often a widget reloads (roughly every 15 minutes or more, by system budget). A CGM reading every 5 minutes won't reach a widget on time, and that's what the community is complaining about. So the widget never pretends:

- The reading's age is drawn with `Text(date, style: .relative)`, which counts up live without a reload. "6 min ago" is always true.
- Over 15 minutes the number greys, the arrow goes, and the age says so (DM-1, same rule as the dashboard).
- The graph's right edge stops at the last reading; the gap to now is drawn empty (VIS-4).

## Settings (an overview at a glance)

Set by long-pressing the widget → Edit Widget (WidgetKit `AppIntentConfiguration`). Defaults in bold.

| Setting | Choices | Notes |
|---|---|---|
| Graph window | 1h · **3h** · 6h · 12h · 24h | Small size shows 1h or 3h only |
| Number size | **Standard** · Large | Large drops the graph in the small size, for zoomed displays and older eyes |
| Range colour | **On** · Off | The number takes the band colour *and* a word ("In range", "Low"); never colour alone (VIS-5) |
| Show with glucose | **Active insulin and carbs** · Time in range today · Site day · Loop settings now · Nothing | One extra line or panel; all read-only observations |
| Night | **Off** · Dim 10pm–6am · Always dim | Lower luminance for the nightstand; DM-8 night is real |
| Units | **Follow the app** · mg/dL · mmol/L | |

"Loop settings now" is a read-only card: current target, insulin sensitivity and carb ratio for this hour, as Loop has them. Nothing on the widget changes Loop (SAFE-3), and nothing tells anyone what to dose (SAFE-1).

### Sizes

- **Small:** number, arrow, age, a 1h or 3h sparkline.
- **Medium:** number block on the left, graph on the right with the target band drawn (DM-2).
- **Large:** graph on top; below it the chosen extra (time in range today, Site day bars, or Loop settings now).
- **Extra large (Mac only):** the Glance row: in range, average, lows, active insulin, site day.

## Two ways to build it

### A. One iPhone widget, shown on the Mac too (recommended first)

macOS 14 and later can place iPhone widgets on the Mac desktop and in Notification Center when both devices use the same Apple ID. One WidgetKit extension in `ios/App` covers the phone's Home Screen, the phone's Lock Screen and the Mac.

- Signing is already set up (team in `ios/App/App.xcodeproj`).
- The phone already has the data (Apple Health and Nightscout).
- Work: a Widget Extension target, an App Group so the app writes the latest snapshot for the widget, the AppIntent settings above, and a `WidgetCenter.reloadTimelines` call when new readings land.
- Limits: the Mac shows what the phone last wrote; the phone needs to be nearby or on the same network.

### B. A native Mac widget inside the desktop app

The Electron app hosts a WidgetKit extension in `LoopStack.app/Contents/PlugIns`.

- Today the desktop build is unsigned (`identity: null` in `desktop/package.json`). Widgets need the host and the extension signed with the same team and an App Group, and a downloadable app needs notarizing.
- Work: an Xcode macOS widget target, electron-builder signing and notarization, an `afterPack` step that copies the `.appex` in, and the Electron main process writing a snapshot JSON to the App Group container after each Nightscout read.
- Gains: the Mac's own Nightscout data and Site day, with no phone needed.

A gets a widget on both devices from one target, with the signing already done. B is the right second step once the desktop app is signed for distribution anyway.

## Copy and safety

- Observations only. No "take", "bolus", "correct"; no dose figures beyond what Loop already shows as active insulin.
- Run `check_copy` on every string and `review_change` before merge.
