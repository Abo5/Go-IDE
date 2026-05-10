import Foundation

public enum Builtins {
    /// Returns the v1 set of registered commands. Add new built-ins here
    /// (and register a corresponding capability test).
    public static func all() -> [any TerminalCommand] {
        [
            PwdCommand(),
            EchoCommand(),
            LsCommand(),
            CatCommand()
        ]
    }
}
