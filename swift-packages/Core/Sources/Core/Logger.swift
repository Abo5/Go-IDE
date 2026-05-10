import Foundation
import os

public enum LogLevel: Int, Comparable, Sendable {
    case debug = 0, info = 1, warn = 2, error = 3
    public static func < (lhs: LogLevel, rhs: LogLevel) -> Bool { lhs.rawValue < rhs.rawValue }
}

public protocol LoggerSink: Sendable {
    func emit(level: LogLevel, channel: String, message: String, meta: [String: String])
}

public struct OSLogSink: LoggerSink {
    private let subsystem: String
    public init(subsystem: String = "com.codex.app") { self.subsystem = subsystem }
    public func emit(level: LogLevel, channel: String, message: String, meta: [String: String]) {
        let log = OSLog(subsystem: subsystem, category: channel)
        let type: OSLogType
        switch level {
        case .debug: type = .debug
        case .info:  type = .info
        case .warn:  type = .default
        case .error: type = .error
        }
        os_log("%{public}@ %{public}@", log: log, type: type, message,
               meta.isEmpty ? "" : String(describing: meta))
    }
}

public actor Logger {
    public static let shared = Logger(channel: "core", sink: OSLogSink())

    private let channel: String
    private let sink: any LoggerSink
    private let minLevel: LogLevel

    public init(channel: String, sink: any LoggerSink, minLevel: LogLevel = .info) {
        self.channel = channel
        self.sink = sink
        self.minLevel = minLevel
    }

    public func info(_ msg: String, meta: [String: String] = [:])  { log(.info, msg, meta) }
    public func warn(_ msg: String, meta: [String: String] = [:])  { log(.warn, msg, meta) }
    public func error(_ msg: String, meta: [String: String] = [:]) { log(.error, msg, meta) }

    private func log(_ level: LogLevel, _ msg: String, _ meta: [String: String]) {
        guard level >= minLevel else { return }
        sink.emit(level: level, channel: channel, message: msg, meta: meta)
    }
}
