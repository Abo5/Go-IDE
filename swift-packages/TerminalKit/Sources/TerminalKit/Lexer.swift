import Foundation

/// Tokenizes a single line of input into a flat list of `Token`s.
///
/// Lexer is intentionally restrictive: it accepts only what the
/// command runner can validate. By design, it rejects:
///   - backtick substitution: `` ` ... ` ``
///   - `$()` / `$VAR` substitution
///
/// Supported escape sequences inside double quotes: `\\`, `\"`, `\n`, `\t`.
public struct Lexer: Sendable {
    public init() {}

    public func tokenize(_ source: String) throws -> [Token] {
        let chars = Array(source)
        var tokens: [Token] = []
        var i = 0

        while i < chars.count {
            let c = chars[i]

            if c.isWhitespace {
                i += 1
                continue
            }

            if c == "|" {
                tokens.append(Token(kind: .pipe, position: i))
                i += 1
                continue
            }

            if c == ">" {
                let start = i
                if i + 1 < chars.count, chars[i + 1] == ">" {
                    tokens.append(Token(kind: .redirect(append: true), position: start))
                    i += 2
                } else {
                    tokens.append(Token(kind: .redirect(append: false), position: start))
                    i += 1
                }
                continue
            }

            if c == "`" {
                throw LexError.backtickNotAllowed(position: i)
            }
            if c == "$" {
                // $VAR or $(...) — both rejected.
                throw LexError.dollarSubstitutionNotAllowed(position: i)
            }

            // Word: read until whitespace or operator, supporting quotes.
            let (word, next) = try readWord(chars: chars, from: i)
            tokens.append(Token(kind: .word(word), position: i))
            i = next
        }

        return tokens
    }

    private func readWord(chars: [Character], from start: Int) throws -> (String, Int) {
        var buf = ""
        var i = start

        while i < chars.count {
            let c = chars[i]
            if c.isWhitespace || c == "|" || c == ">" {
                break
            }
            if c == "`" {
                throw LexError.backtickNotAllowed(position: i)
            }
            if c == "$" {
                throw LexError.dollarSubstitutionNotAllowed(position: i)
            }

            if c == "'" {
                let (segment, end) = try readSingleQuoted(chars: chars, from: i + 1, openedAt: i)
                buf.append(segment)
                i = end
                continue
            }
            if c == "\"" {
                let (segment, end) = try readDoubleQuoted(chars: chars, from: i + 1, openedAt: i)
                buf.append(segment)
                i = end
                continue
            }
            if c == "\\" {
                // Outside quotes, backslash escapes next char literally.
                if i + 1 >= chars.count {
                    throw LexError.invalidEscape(position: i)
                }
                buf.append(chars[i + 1])
                i += 2
                continue
            }
            buf.append(c)
            i += 1
        }

        return (buf, i)
    }

    private func readSingleQuoted(chars: [Character], from start: Int, openedAt: Int) throws -> (String, Int) {
        var buf = ""
        var i = start
        while i < chars.count {
            let c = chars[i]
            if c == "'" {
                return (buf, i + 1)
            }
            // Single quotes are literal — no escapes processed.
            buf.append(c)
            i += 1
        }
        throw LexError.unterminatedQuote(position: openedAt)
    }

    private func readDoubleQuoted(chars: [Character], from start: Int, openedAt: Int) throws -> (String, Int) {
        var buf = ""
        var i = start
        while i < chars.count {
            let c = chars[i]
            if c == "\"" {
                return (buf, i + 1)
            }
            if c == "`" {
                throw LexError.backtickNotAllowed(position: i)
            }
            if c == "$" {
                throw LexError.dollarSubstitutionNotAllowed(position: i)
            }
            if c == "\\" {
                guard i + 1 < chars.count else {
                    throw LexError.invalidEscape(position: i)
                }
                let next = chars[i + 1]
                switch next {
                case "\\": buf.append("\\")
                case "\"": buf.append("\"")
                case "n":  buf.append("\n")
                case "t":  buf.append("\t")
                default:
                    throw LexError.invalidEscape(position: i)
                }
                i += 2
                continue
            }
            buf.append(c)
            i += 1
        }
        throw LexError.unterminatedQuote(position: openedAt)
    }
}
