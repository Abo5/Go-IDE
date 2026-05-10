import Foundation

/// Authoritative registry for action manifests + handlers. All extensions
/// (Share, Widget, Intents) and the main app talk to the same registry
/// type. Concurrency-safe: an actor isolates mutable state.
public actor ActionRegistry {
    private var manifests: [String: ActionManifest] = [:]
    private var handlers: [String: any ActionHandler] = [:]

    private let policy: any CapabilityPolicy
    private let audit: any AuditSink
    private let clock: () -> Date
    private let invocationIDFactory: () -> String

    public init(
        policy: any CapabilityPolicy = AllowAllPolicy(),
        audit: any AuditSink = InMemoryAuditSink(),
        clock: @escaping () -> Date = Date.init,
        invocationIDFactory: @escaping () -> String = {
            "inv_" + UUID().uuidString.lowercased()
        }
    ) {
        self.policy = policy
        self.audit = audit
        self.clock = clock
        self.invocationIDFactory = invocationIDFactory
    }

    // MARK: - Registration

    public func register(manifest: ActionManifest) throws {
        try manifest.validate()
        if manifests[manifest.id] != nil {
            throw CodexError.workflow("Action \"\(manifest.id)\" already registered")
        }
        manifests[manifest.id] = manifest
    }

    public func register(handler: any ActionHandler) throws {
        if handlers[handler.handlerID] != nil {
            throw CodexError.workflow("Handler \"\(handler.handlerID)\" already registered")
        }
        handlers[handler.handlerID] = handler
    }

    public func registerAll(manifestData: [Data]) throws {
        for data in manifestData {
            let manifest = try ActionManifest.load(from: data)
            try register(manifest: manifest)
        }
    }

    // MARK: - Lookup

    public func has(actionID: String) -> Bool {
        manifests[actionID] != nil
    }

    public func get(actionID: String) throws -> ActionManifest {
        guard let m = manifests[actionID] else {
            throw CodexError.actionNotFound(actionID)
        }
        return m
    }

    public func list() -> [ActionManifest] {
        Array(manifests.values)
    }

    public func auditEntries(limit: Int? = nil) async -> [AuditEntry] {
        await audit.list(limit: limit)
    }

    // MARK: - Execution

    public func run(
        actionID: String,
        inputs: ActionInputs,
        params: ActionParams,
        workspaceID: String? = nil
    ) async throws -> ActionOutputs {
        let manifest = try get(actionID: actionID)
        guard let handler = handlers[manifest.handler] else {
            throw CodexError.handlerNotFound(handlerID: manifest.handler, actionID: actionID)
        }

        // 1. Capability gate.
        if let denied = firstDeniedCapability(
            manifest.capabilities, actionID: actionID, workspaceID: workspaceID
        ) {
            await recordAudit(
                actionID: actionID,
                workspaceID: workspaceID,
                startedAt: clock(),
                finishedAt: clock(),
                capabilities: manifest.capabilities,
                status: .denied,
                error: CodexError.capabilityDenied(denied, actionID: actionID)
            )
            throw CodexError.capabilityDenied(denied, actionID: actionID)
        }

        // 2. Input validation.
        let missing = missingInputs(manifest: manifest, inputs: inputs)
        if !missing.isEmpty {
            throw CodexError.inputValidation(actionID: actionID, missing: missing)
        }

        // 3. Build context.
        let invocationID = invocationIDFactory()
        let startedAt = clock()
        let context = ActionContext(
            actionID: actionID,
            invocationID: invocationID,
            workspaceID: workspaceID,
            startedAt: startedAt,
            logger: Logger(channel: "action.\(actionID)", sink: OSLogSink())
        )

        // 4. Dispatch + audit.
        do {
            let outputs = try await handler.run(
                manifest: manifest,
                inputs: inputs,
                params: params,
                context: context
            )
            await recordAudit(
                actionID: actionID,
                workspaceID: workspaceID,
                startedAt: startedAt,
                finishedAt: clock(),
                capabilities: manifest.capabilities,
                status: .ok,
                error: nil
            )
            return outputs
        } catch is CancellationError {
            await recordAudit(
                actionID: actionID,
                workspaceID: workspaceID,
                startedAt: startedAt,
                finishedAt: clock(),
                capabilities: manifest.capabilities,
                status: .cancelled,
                error: CodexError.cancelled
            )
            throw CodexError.cancelled
        } catch {
            await recordAudit(
                actionID: actionID,
                workspaceID: workspaceID,
                startedAt: startedAt,
                finishedAt: clock(),
                capabilities: manifest.capabilities,
                status: .error,
                error: error
            )
            throw error
        }
    }

    // MARK: - Internals

    private func firstDeniedCapability(
        _ caps: [Capability],
        actionID: String,
        workspaceID: String?
    ) -> Capability? {
        for c in caps where !policy.isGranted(c, actionID: actionID, workspaceID: workspaceID) {
            return c
        }
        return nil
    }

    private func missingInputs(
        manifest: ActionManifest,
        inputs: ActionInputs
    ) -> [String] {
        var missing: [String] = []
        for def in manifest.inputs where def.required {
            guard let value = inputs[def.name] else {
                missing.append(def.name)
                continue
            }
            if def.multiple {
                let count: Int
                switch value {
                case .files(let fs): count = fs.count
                case .texts(let ts): count = ts.count
                case .file, .text, .url: count = 1
                }
                if count == 0 { missing.append(def.name) }
            }
        }
        return missing
    }

    private func recordAudit(
        actionID: String,
        workspaceID: String?,
        startedAt: Date,
        finishedAt: Date,
        capabilities: [Capability],
        status: AuditStatus,
        error: Error?
    ) async {
        let entry = AuditEntry(
            invocationID: invocationIDFactory(),
            actionID: actionID,
            workspaceID: workspaceID,
            startedAt: startedAt,
            finishedAt: finishedAt,
            capabilitiesUsed: capabilities,
            status: status,
            errorName: error.map { String(describing: type(of: $0)) },
            errorMessage: error?.localizedDescription
        )
        await audit.record(entry)
    }
}
