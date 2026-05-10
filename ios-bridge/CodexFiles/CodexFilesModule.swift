// CodexFilesModule.swift
//
// File operations: stages a Share-Sheet item into the App Group, lists
// workspace files. Heavy work (PDF/OCR) does not happen here — those are
// Action handlers.

import Foundation
import React

@objc(CodexFilesNative)
public final class CodexFilesModule: NSObject {

    @objc public static func requiresMainQueueSetup() -> Bool { false }
    @objc public func methodQueue() -> DispatchQueue {
        DispatchQueue(label: "codex.files.module")
    }

    @objc(stageSharedFile:resolver:rejecter:)
    public func stageSharedFile(
        _ sourcePath: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let path = sourcePath as String
        Task {
            do {
                let pointer = try await self.stage(path)
                resolve(pointer)
            } catch {
                reject("stage_failed", error.localizedDescription, error)
            }
        }
    }

    @objc(listWorkspaceFiles:dirPath:resolver:rejecter:)
    public func listWorkspaceFiles(
        _ workspaceID: NSString,
        dirPath: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        // TODO: when WorkspaceVFS is wired (Phase 2), this enumerates the
        // workspace's directory and returns relative paths + metadata.
        resolve([])
    }

    // MARK: - Internals

    private func stage(_ sourcePath: String) async throws -> [String: Any] {
        // App Group container ID — must match the shared entitlement.
        let groupID = "group.com.codex.app"
        guard let groupURL = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: groupID
        ) else {
            throw NSError(
                domain: "CodexFiles", code: 500,
                userInfo: [NSLocalizedDescriptionKey:
                    "App Group \(groupID) not available — check entitlements"]
            )
        }
        let stagingDir = groupURL.appendingPathComponent("staging", isDirectory: true)
        try FileManager.default.createDirectory(
            at: stagingDir, withIntermediateDirectories: true
        )
        let id = "fp_" + UUID().uuidString.lowercased()
        let displayName = (sourcePath as NSString).lastPathComponent
        let dest = stagingDir.appendingPathComponent("\(id)_\(displayName)")

        let src = URL(fileURLWithPath: sourcePath)
        try FileManager.default.copyItem(at: src, to: dest)

        let attrs = try FileManager.default.attributesOfItem(atPath: dest.path)
        let size = (attrs[.size] as? NSNumber)?.int64Value ?? 0
        let mime = mimeTypeFor(displayName: displayName)

        return [
            "id": id,
            "path": dest.path,
            "mime": mime,
            "sizeBytes": size,
            "displayName": displayName,
            "stagedAt": Int(Date().timeIntervalSince1970 * 1000)
        ]
    }

    private func mimeTypeFor(displayName: String) -> String {
        let ext = (displayName as NSString).pathExtension.lowercased()
        switch ext {
        case "pdf":  return "application/pdf"
        case "png":  return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "heic": return "image/heic"
        case "txt":  return "text/plain"
        case "md":   return "text/markdown"
        default:     return "application/octet-stream"
        }
    }
}
