// LoopStackSyncPlugin
//
// The phone's side of the sync folder: LoopStack's own iCloud Drive folder
// (iCloud Drive → LoopStack, the app's ubiquity container's Documents). The
// Mac app keeps the same files there (desktop/electron/foldersync.cjs), so a
// suggestion tracked on one shows up on the other.
//
// It reads and writes only files named loopstack-<name>.json in that folder,
// each under 900 KB, and nothing about Loop, a pump or a pod. All merging is
// done in the web layer (src/lib/sync/trackedFile.ts); this only moves text.
// Off until the person turns it on in the app.

import Foundation
import Capacitor

@objc(LoopStackSyncPlugin)
public class LoopStackSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LoopStackSyncPlugin"
    public let jsName = "LoopStackSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
    ]

    private static let containerId = "iCloud.com.ryandeboer.loopstack"
    private static let maxBytes = 900 * 1024
    private static let namePattern = try! NSRegularExpression(pattern: "^loopstack-[a-z0-9-]{1,60}\\.json$")
    private let queue = DispatchQueue(label: "app.loopstack.sync", qos: .utility)

    private static func validName(_ name: String) -> Bool {
        let range = NSRange(name.startIndex..., in: name)
        return namePattern.firstMatch(in: name, range: range) != nil
    }

    /// The folder, created if needed. Nil when iCloud Drive is off or the container isn't available.
    /// url(forUbiquityContainerIdentifier:) can block, so this only runs on `queue`.
    private func folder() -> URL? {
        guard FileManager.default.ubiquityIdentityToken != nil,
              let root = FileManager.default.url(forUbiquityContainerIdentifier: Self.containerId) else { return nil }
        let docs = root.appendingPathComponent("Documents", isDirectory: true)
        if !FileManager.default.fileExists(atPath: docs.path) {
            try? FileManager.default.createDirectory(at: docs, withIntermediateDirectories: true)
        }
        return docs
    }

    private func isDownloaded(_ url: URL) -> Bool {
        let v = try? url.resourceValues(forKeys: [.ubiquitousItemDownloadingStatusKey])
        guard let status = v?.ubiquitousItemDownloadingStatus else { return true }
        return status == .current
    }

    @objc func status(_ call: CAPPluginCall) {
        queue.async {
            if FileManager.default.ubiquityIdentityToken == nil {
                call.resolve(["available": false, "reason": "no-account"])
                return
            }
            call.resolve(self.folder() == nil ? ["available": false, "reason": "no-container"] : ["available": true])
        }
    }

    @objc func list(_ call: CAPPluginCall) {
        queue.async {
            guard let docs = self.folder() else { call.reject("iCloud Drive is not available."); return }
            let names = (try? FileManager.default.contentsOfDirectory(atPath: docs.path)) ?? []
            var files: [[String: Any]] = []
            for raw in names {
                // A file still in the cloud can show as ".<name>.icloud".
                var name = raw
                var downloaded = true
                if raw.hasPrefix("."), raw.hasSuffix(".icloud") {
                    name = String(raw.dropFirst().dropLast(".icloud".count))
                    downloaded = false
                }
                guard Self.validName(name) else { continue }
                let url = docs.appendingPathComponent(name)
                if downloaded { downloaded = self.isDownloaded(url) }
                if !downloaded { try? FileManager.default.startDownloadingUbiquitousItem(at: url) }
                files.append(["name": name, "downloaded": downloaded])
            }
            call.resolve(["files": files])
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), Self.validName(name) else { call.reject("Not a LoopStack sync file."); return }
        queue.async {
            guard let docs = self.folder() else { call.reject("iCloud Drive is not available."); return }
            let url = docs.appendingPathComponent(name)
            let placeholder = docs.appendingPathComponent(".\(name).icloud")
            let fm = FileManager.default
            if !fm.fileExists(atPath: url.path) {
                if fm.fileExists(atPath: placeholder.path) {
                    try? fm.startDownloadingUbiquitousItem(at: url)
                    call.resolve(["status": "downloading"])
                } else {
                    call.resolve(["status": "missing"])
                }
                return
            }
            if !self.isDownloaded(url) {
                try? fm.startDownloadingUbiquitousItem(at: url)
                call.resolve(["status": "downloading"])
                return
            }
            var coordError: NSError?
            var result: [String: Any] = ["status": "unreadable"]
            NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: [], error: &coordError) { readURL in
                guard let data = try? Data(contentsOf: readURL) else { return }
                if data.count > Self.maxBytes { result = ["status": "tooLarge"]; return }
                if let text = String(data: data, encoding: .utf8) { result = ["status": "ok", "text": text] }
            }
            call.resolve(coordError == nil ? result : ["status": "unreadable"])
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), Self.validName(name) else { call.reject("Not a LoopStack sync file."); return }
        guard let text = call.getString("text"), let data = text.data(using: .utf8) else { call.reject("Nothing to write."); return }
        guard data.count <= Self.maxBytes else { call.reject("That is too large to sync."); return }
        queue.async {
            guard let docs = self.folder() else { call.reject("iCloud Drive is not available."); return }
            let url = docs.appendingPathComponent(name)
            var coordError: NSError?
            var writeError: Error?
            NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { writeURL in
                do { try data.write(to: writeURL, options: .atomic) } catch { writeError = error }
            }
            if coordError != nil || writeError != nil {
                call.reject("Could not write to iCloud Drive.")
                return
            }
            call.resolve(["ok": true])
        }
    }
}
