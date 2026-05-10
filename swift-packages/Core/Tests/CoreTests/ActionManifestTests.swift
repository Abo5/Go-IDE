import XCTest
@testable import Core

final class ActionManifestTests: XCTestCase {
    func testLoadValidManifest() throws {
        let json = #"""
        {
          "id": "com.codex.actions.test",
          "version": "1.0.0",
          "displayName": {"en": "Test"},
          "category": "utility",
          "inputs": [{"name":"in","type":"text","multiple":false,"required":true}],
          "outputs": [{"name":"out","type":"text"}],
          "parameters": [],
          "capabilities": ["read.workspace"],
          "handler": "native.test"
        }
        """#.data(using: .utf8)!
        let manifest = try ActionManifest.load(from: json)
        XCTAssertEqual(manifest.id, "com.codex.actions.test")
        XCTAssertEqual(manifest.handler, "native.test")
        XCTAssertEqual(manifest.capabilities, [.readWorkspace])
    }

    func testRejectsInvalidID() {
        let json = #"""
        {
          "id": "BadID",
          "version": "1.0.0",
          "displayName": {"en":"x"},
          "category": "utility",
          "inputs": [],
          "outputs": [{"name":"o","type":"text"}],
          "parameters": [],
          "capabilities": [],
          "handler": "h"
        }
        """#.data(using: .utf8)!
        XCTAssertThrowsError(try ActionManifest.load(from: json)) { error in
            guard case ManifestError.invalidID = error else {
                return XCTFail("expected invalidID, got \(error)")
            }
        }
    }

    func testRejectsMissingOutputs() {
        let json = #"""
        {
          "id": "com.x.y.z",
          "version": "1.0.0",
          "displayName": {"en":"x"},
          "category": "utility",
          "inputs": [],
          "outputs": [],
          "parameters": [],
          "capabilities": [],
          "handler": "h"
        }
        """#.data(using: .utf8)!
        XCTAssertThrowsError(try ActionManifest.load(from: json)) { error in
            guard case ManifestError.missingOutputs = error else {
                return XCTFail("expected missingOutputs, got \(error)")
            }
        }
    }
}

final class FileTypeTests: XCTestCase {
    func testImageAcceptsCommonMimes() {
        XCTAssertTrue(FileType.image.accepts(mime: "image/png"))
        XCTAssertTrue(FileType.image.accepts(mime: "image/jpeg"))
        XCTAssertFalse(FileType.image.accepts(mime: "application/pdf"))
    }

    func testFileAnyAcceptsAll() {
        XCTAssertTrue(FileType.fileAny.accepts(mime: "any/thing"))
    }

    func testPDFAcceptsApplicationPDF() {
        XCTAssertTrue(FileType.pdf.accepts(mime: "application/pdf"))
        XCTAssertFalse(FileType.pdf.accepts(mime: "image/png"))
    }
}
