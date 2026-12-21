/**
 * Converged TypeScript SDK abstraction over Rust `prosody-semantics` (`DynamicState` + `UuidHamt`)
 * and next-generation tool calls derived directly from UCLA dynamic semantics.
 *
 * Wire shapes mirror `prosody_semantics::graph::{BoundArgument, ToolDerivation, SemanticFact}`
 * verbatim; raw JSON is parsed once at the boundary (`parseToolDerivations`).
 */
/**
 * Bind a strongly typed `SemanticTool<TArgs, TOutput>` into a `RegisteredSemanticTool`
 * for `SemanticToolDispatcher` without leaking `any` across the public SDK boundary.
 */
export function defineSemanticTool(tool) {
    const registered = {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        effect: tool.effect,
        execute: (args, ctx) => tool.execute(args, ctx),
    };
    if (tool.toSemanticFacts !== undefined) {
        const project = tool.toSemanticFacts.bind(tool);
        return {
            ...registered,
            toSemanticFacts: (output, ctx) => project(output, ctx),
        };
    }
    return registered;
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function str(record, key) {
    const value = record[key];
    if (typeof value !== 'string') {
        throw new Error(`Expected string for "${key}" in ToolDerivation payload`);
    }
    return value;
}
function strArray(record, key) {
    const value = record[key];
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
        throw new Error(`Expected string[] for "${key}" in ToolDerivation payload`);
    }
    return value;
}
function parseBoundArgument(raw) {
    if (!isRecord(raw))
        throw new Error('BoundArgument must be an object');
    return {
        parameter: str(raw, 'parameter'),
        kind: str(raw, 'kind'),
        referentId: str(raw, 'referent_id'),
        resolved: raw.resolved ?? null,
        ...(raw.value !== undefined ? { value: raw.value } : {}),
        witnesses: strArray(raw, 'witnesses'),
    };
}
/**
 * Parse raw JSON produced by Rust `prosody_semantics::graph::DynamicState::derive_tools`
 * (or N-API `Gameboard.deriveTools`) once at the wire boundary into typed `ToolDerivation`s.
 */
export function parseToolDerivations(input) {
    const decoded = typeof input === 'string' ? JSON.parse(input) : input;
    if (!Array.isArray(decoded)) {
        throw new Error('ToolDerivation payload must be an array');
    }
    return decoded.map((entry) => {
        if (!isRecord(entry))
            throw new Error('ToolDerivation entry must be an object');
        const status = str(entry, 'status');
        switch (status) {
            case 'ready': {
                const rawArgs = entry.arguments;
                if (!isRecord(rawArgs))
                    throw new Error('Ready ToolDerivation requires arguments object');
                const args = {};
                for (const [param, bound] of Object.entries(rawArgs)) {
                    args[param] = parseBoundArgument(bound);
                }
                return {
                    status: 'ready',
                    taskId: str(entry, 'task_id'),
                    tool: str(entry, 'tool'),
                    toolId: str(entry, 'tool_id'),
                    effectId: str(entry, 'effect_id'),
                    arguments: args,
                    proofDatoms: strArray(entry, 'proof_datoms'),
                    stateRoot: str(entry, 'state_root'),
                };
            }
            case 'needs_argument':
                return {
                    status: 'needs_argument',
                    taskId: str(entry, 'task_id'),
                    tool: str(entry, 'tool'),
                    parameter: str(entry, 'parameter'),
                    kind: str(entry, 'kind'),
                };
            case 'needs_grounding':
                return {
                    status: 'needs_grounding',
                    taskId: str(entry, 'task_id'),
                    tool: str(entry, 'tool'),
                    parameter: str(entry, 'parameter'),
                    kind: str(entry, 'kind'),
                    referentId: str(entry, 'referent_id'),
                    ...(entry.value !== undefined ? { value: entry.value } : {}),
                };
            case 'blocked_by_requirement':
                return {
                    status: 'blocked_by_requirement',
                    taskId: str(entry, 'task_id'),
                    tool: str(entry, 'tool'),
                    detail: str(entry, 'detail'),
                };
            case 'blocked_by_monitor':
                return {
                    status: 'blocked_by_monitor',
                    taskId: str(entry, 'task_id'),
                    tool: str(entry, 'tool'),
                    directive: str(entry, 'directive'),
                };
            default:
                throw new Error(`Unknown ToolDerivation status "${status}"`);
        }
    });
}
/** Extract flat JSON tool arguments from a proven `ReadyToolDerivation`. */
export function resolvedToolArguments(derivation) {
    const args = {};
    for (const [parameter, bound] of Object.entries(derivation.arguments)) {
        args[parameter] = bound.resolved;
    }
    return args;
}
/** Format a human/diagnostic denial reason for any non-ready `ToolDerivation`. */
export function describeBlockedDerivation(derivation) {
    switch (derivation.status) {
        case 'needs_argument':
            return `missing semantic argument "${derivation.parameter}" (${derivation.kind})`;
        case 'needs_grounding':
            return `referent "${derivation.parameter}" (${derivation.referentId}) requires grounding confirmation`;
        case 'blocked_by_requirement':
            return `semantic requirement unsatisfied: ${derivation.detail}`;
        case 'blocked_by_monitor':
            return `temporal monitor "${derivation.directive}" unsatisfied`;
    }
}
/**
 * Deterministic dispatcher driving registered `SemanticTool`s strictly from Rust
 * `DynamicState::derive_tools` proofs, deduplicating by UUIDv5 `effectId` and folding
 * typed `SemanticFact`s back into the `UuidHamt` for multi-step READ → WRITE chaining.
 */
export class SemanticToolDispatcher {
    #engine;
    #tools = new Map();
    #effects;
    #wrap;
    constructor(options) {
        this.#engine = options.engine;
        for (const tool of options.tools) {
            this.#tools.set(tool.name, tool);
        }
        const seen = new Set();
        this.#effects = options.effectStore ?? {
            has: (id) => seen.has(id),
            mark: (id) => {
                seen.add(id);
            },
        };
        this.#wrap = options.wrapExecute;
    }
    async dispatch(options = {}) {
        const sessionOnly = options.sessionOnly ?? true;
        const maxRounds = Math.max(1, options.maxRounds ?? 4);
        const stateRootBefore = this.#engine.stateRoot();
        const executed = [];
        const skippedDuplicates = [];
        let blocked = [];
        let rounds = 0;
        for (let round = 0; round < maxRounds; round += 1) {
            rounds += 1;
            const derivations = this.#engine.deriveTools(sessionOnly);
            const ready = [];
            blocked = [];
            for (const derivation of derivations) {
                if (derivation.status === 'ready')
                    ready.push(derivation);
                else
                    blocked.push(derivation);
            }
            let progressed = false;
            for (const derivation of ready) {
                if (await this.#effects.has(derivation.effectId)) {
                    skippedDuplicates.push(derivation.effectId);
                    continue;
                }
                const tool = this.#tools.get(derivation.tool);
                if (tool === undefined)
                    continue;
                const args = resolvedToolArguments(derivation);
                const ctx = {
                    taskId: derivation.taskId,
                    toolId: derivation.toolId,
                    effectId: derivation.effectId,
                    stateRoot: derivation.stateRoot,
                    proofDatoms: derivation.proofDatoms,
                    boundArguments: derivation.arguments,
                    ...(options.signal !== undefined ? { signal: options.signal } : {}),
                };
                const run = () => Promise.resolve(tool.execute(args, ctx));
                let ok = true;
                let output;
                let error;
                let facts = [];
                try {
                    output = this.#wrap ? await this.#wrap({ ...ctx, tool: tool.name, args }, run) : await run();
                    if (tool.toSemanticFacts !== undefined) {
                        facts = tool.toSemanticFacts(output, ctx);
                    }
                }
                catch (cause) {
                    ok = false;
                    error = cause instanceof Error ? cause.message : String(cause);
                }
                await this.#effects.mark(derivation.effectId);
                const stateRootAfter = this.#engine.recordToolResult !== undefined && facts.length === 0 && ok
                    ? this.#engine.recordToolResult(derivation.taskId, derivation.effectId, ok, output ?? {})
                    : this.#engine.recordToolEffect(derivation.taskId, derivation.effectId, ok, facts);
                executed.push({
                    tool: derivation.tool,
                    taskId: derivation.taskId,
                    effectId: derivation.effectId,
                    stateRootBefore: derivation.stateRoot,
                    stateRootAfter,
                    args,
                    ok,
                    ...(ok ? { output } : { error }),
                    facts,
                });
                progressed = true;
            }
            if (!progressed)
                break;
        }
        return {
            stateRootBefore,
            stateRootAfter: this.#engine.stateRoot(),
            rounds,
            executed,
            blocked,
            skippedDuplicates,
        };
    }
}
/** Adapt a `SemanticTool` or `RegisteredSemanticTool` to the LiveKit `RoomTool` RPC surface. */
export function semanticToolAsRoomTool(tool, resolveContext) {
    return {
        definition: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
        },
        run: async (args) => {
            const result = await tool.execute(args, resolveContext(args));
            return typeof result === 'string' ? result : JSON.stringify(result);
        },
    };
}
