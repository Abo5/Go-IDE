import Foundation

/// High-level state for an open file in the editor. Holds the text model
/// and the most recent parse result. The UI subscribes to changes via the
/// `version` counter — re-render when it bumps.
public actor EditorState {
    public let id: String
    public let path: String
    public let parser: any SyntaxParser

    private let model: TextModel
    private(set) var tree: SyntaxTree
    private(set) var version: Int = 0

    public init(
        id: String = UUID().uuidString,
        path: String,
        initial: String = "",
        parser: any SyntaxParser
    ) async {
        self.id = id
        self.path = path
        self.parser = parser
        self.model = TextModel(initial)
        self.tree = await parser.parse(initial)
    }

    public func text() -> String { model.text }
    public func currentVersion() -> Int { version }
    public func currentTree() -> SyntaxTree { tree }

    public func apply(_ edit: TextEdit) async {
        model.apply(edit)
        version &+= 1
        tree = await parser.parse(model.text)
    }

    public func replaceAll(_ source: String) async {
        let length = model.length
        model.apply(TextEdit(
            range: OffsetRange(start: 0, end: length),
            replacement: source
        ))
        version &+= 1
        tree = await parser.parse(source)
    }

    public func substring(_ range: OffsetRange) -> String {
        model.substring(range)
    }
}
