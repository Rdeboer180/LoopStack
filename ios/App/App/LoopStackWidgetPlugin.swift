// LoopStackWidgetPlugin
//
// Hands the Home Screen / Lock Screen widget its data. The web layer builds one
// small JSON snapshot from what the app already shows (src/lib/widget); this
// writes it into the shared App Group folder as loopstack-widget.json and asks
// iOS to redraw the widget. The widget reads that file and nothing else.
//
// Read only: nothing here touches Loop, a pump, a pod or a CGM (SAFE-3).

import Foundation
import Capacitor
import WidgetKit

@objc(LoopStackWidgetPlugin)
public class LoopStackWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LoopStackWidgetPlugin"
    public let jsName = "LoopStackWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
    ]

    private static let group = "group.com.ryandeboer.loopstack"
    private static let fileName = "loopstack-widget.json"
    private static let maxBytes = 200 * 1024
    private let queue = DispatchQueue(label: "app.loopstack.widget", qos: .utility)

    @objc func write(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), let data = json.data(using: .utf8), data.count <= Self.maxBytes else {
            call.reject("The widget snapshot was missing or too large.")
            return
        }
        queue.async {
            // Only a v1 snapshot object is accepted; anything else is refused.
            guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any], obj["v"] as? Int == 1 else {
                call.reject("The widget snapshot was not in the expected shape.")
                return
            }
            guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else {
                call.reject("The shared widget folder is not available.")
                return
            }
            do {
                try data.write(to: root.appendingPathComponent(Self.fileName), options: .atomic)
                WidgetCenter.shared.reloadAllTimelines()
                call.resolve(["ok": true])
            } catch {
                call.reject("Could not write the widget snapshot.")
            }
        }
    }
}
