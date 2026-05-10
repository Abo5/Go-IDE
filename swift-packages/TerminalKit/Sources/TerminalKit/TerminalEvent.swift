import Foundation

/// Emitted by `TerminalSession.execute(...)` so a UI can render
/// progressively. `exit` is always the *final* event for a successful
/// dispatch. `parseError` / `unknownCommand` short-circuit before exit.
public enum TerminalEvent: Equatable, Sendable {
    case stdout(String)
    case stderr(String)
    case clear
    case exit(Int32)
    case parseError(message: String, position: Int?)
    case unknownCommand(String)
}
