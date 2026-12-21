/**
 * Converged TypeScript SDK abstraction over Rust `prosody-semantics` (`DynamicState` + `UuidHamt`)
 * and next-generation tool calls derived directly from UCLA dynamic semantics.
 *
 * Wire shapes mirror `prosody_semantics::graph::{BoundArgument, ToolDerivation, SemanticFact}`
 * verbatim; raw JSON is parsed once at the boundary (`parseToolDerivations`).
 */
import type { RoomTool, RoomToolArguments } from '../conversation/room-tools.js';
export type SemanticToolEffect = 'read' | 'write' | 'idempotent';
export interface BoundArgument {
    readonly parameter: string;
    readonly kind: string;
    readonly referentId: string;
    /** Canonical JSON value projected from the Rust `SemTerm` literal/constant. */
    readonly resolved: unknown;
    /** Raw Rust `SemTerm` JSON when present. */
    readonly value?: unknown;
    readonly witnesses: readonly string[];
}
export interface ReadyToolDerivation {
    readonly status: 'ready';
    readonly taskId: string;
    readonly tool: string;
    readonly toolId: string;
    /** Deterministic UUIDv5 idempotency key derived from `(taskId, stateRoot, seq)`. */
    readonly effectId: string;
    readonly arguments: Readonly<Record<string, BoundArgument>>;
    readonly proofDatoms: readonly string[];
    /** Deterministic Merkle UUIDv5 of the `DynamicState` `UuidHamt` at derivation time. */
    readonly stateRoot: string;
}
export interface NeedsArgumentDerivation {
    readonly status: 'needs_argument';
    readonly taskId: string;
    readonly tool: string;
    readonly parameter: string;
    readonly kind: string;
}
export interface NeedsGroundingDerivation {
    readonly status: 'needs_grounding';
    readonly taskId: string;
    readonly tool: string;
    readonly parameter: string;
    readonly kind: string;
    readonly referentId: string;
    readonly value?: unknown;
}
export interface BlockedByRequirementDerivation {
    readonly status: 'blocked_by_requirement';
    readonly taskId: string;
    readonly tool: string;
    readonly detail: string;
}
export interface BlockedByMonitorDerivation {
    readonly status: 'blocked_by_monitor';
    readonly taskId: string;
    readonly tool: string;
    readonly directive: string;
}
export type ToolDerivation = ReadyToolDerivation | NeedsArgumentDerivation | NeedsGroundingDerivation | BlockedByRequirementDerivation | BlockedByMonitorDerivation;
export type BlockedToolDerivation = Exclude<ToolDerivation, ReadyToolDerivation>;
/** Typed fact projected from a tool result back into Rust `DynamicState` `UuidHamt`. */
export interface SemanticFact {
    readonly kind: string;
    readonly key: string;
    readonly value: unknown;
}
/**
 * Structural contract satisfied by `@prosodyai/gameboard`'s `DirectorBoard` or any
 * remote/replay wrapper over Rust `prosody_semantics::graph::DynamicState`.
 */
export interface SemanticEngine {
    stateRoot(): string;
    deriveTools(sessionOnly?: boolean): readonly ToolDerivation[];
    recordToolEffect(taskId: string, effectId: string, ok: boolean, facts?: readonly SemanticFact[]): string;
    /** Prefer this: Rust `facts_from_tool_output` flattens nested tool JSON before admit. */
    recordToolResult?(taskId: string, effectId: string, ok: boolean, output: unknown): string;
}
export interface SemanticToolContext {
    readonly taskId: string;
    readonly toolId: string;
    /** Deterministic UUIDv5 idempotency key safe to pass as an external `Idempotency-Key`. */
    readonly effectId: string;
    /** Merkle root UUIDv5 of the `DynamicState` that proved this call. */
    readonly stateRoot: string;
    readonly proofDatoms: readonly string[];
    readonly boundArguments: Readonly<Record<string, BoundArgument>>;
    readonly signal?: AbortSignal;
}
export interface SemanticTool<TArgs extends Record<string, unknown> = Record<string, unknown>, TOutput = unknown> {
    readonly name: string;
    readonly description: string;
    readonly parameters: Record<string, unknown>;
    readonly effect: SemanticToolEffect;
    execute(args: TArgs, ctx: SemanticToolContext): Promise<TOutput> | TOutput;
    /** Optional projection of typed tool output back into `DynamicState` referents for downstream chaining. */
    toSemanticFacts?(output: TOutput, ctx: SemanticToolContext): readonly SemanticFact[];
}
/**
 * Type-erased `SemanticTool` safe to store in a heterogeneous `SemanticToolDispatcher`
 * registry without `any`. Construct with {@link defineSemanticTool}.
 */
export interface RegisteredSemanticTool {
    readonly name: string;
    readonly description: string;
    readonly parameters: Record<string, unknown>;
    readonly effect: SemanticToolEffect;
    execute(args: Record<string, unknown>, ctx: SemanticToolContext): Promise<unknown> | unknown;
    toSemanticFacts?(output: unknown, ctx: SemanticToolContext): readonly SemanticFact[];
}
/**
 * Bind a strongly typed `SemanticTool<TArgs, TOutput>` into a `RegisteredSemanticTool`
 * for `SemanticToolDispatcher` without leaking `any` across the public SDK boundary.
 */
export declare function defineSemanticTool<TArgs extends Record<string, unknown> = Record<string, unknown>, TOutput = unknown>(tool: SemanticTool<TArgs, TOutput>): RegisteredSemanticTool;
export interface SemanticEffectStore {
    has(effectId: string): boolean | Promise<boolean>;
    mark(effectId: string): void | Promise<void>;
}
export type SemanticToolWrapper = (ctx: SemanticToolContext & {
    readonly tool: string;
    readonly args: Record<string, unknown>;
}, next: () => Promise<unknown>) => Promise<unknown>;
export interface ExecutedSemanticTool {
    readonly tool: string;
    readonly taskId: string;
    readonly effectId: string;
    readonly stateRootBefore: string;
    readonly stateRootAfter: string;
    readonly args: Record<string, unknown>;
    readonly ok: boolean;
    readonly output?: unknown;
    readonly error?: string;
    readonly facts: readonly SemanticFact[];
}
export interface SemanticDispatchReport {
    readonly stateRootBefore: string;
    readonly stateRootAfter: string;
    readonly rounds: number;
    readonly executed: readonly ExecutedSemanticTool[];
    readonly blocked: readonly BlockedToolDerivation[];
    readonly skippedDuplicates: readonly string[];
}
export interface SemanticDispatchOptions {
    readonly sessionOnly?: boolean;
    /** Maximum deterministic READ → WRITE chaining rounds per dispatch (default 4). */
    readonly maxRounds?: number;
    readonly signal?: AbortSignal;
}
/**
 * Parse raw JSON produced by Rust `prosody_semantics::graph::DynamicState::derive_tools`
 * (or N-API `Gameboard.deriveTools`) once at the wire boundary into typed `ToolDerivation`s.
 */
export declare function parseToolDerivations(input: string | unknown): ToolDerivation[];
/** Extract flat JSON tool arguments from a proven `ReadyToolDerivation`. */
export declare function resolvedToolArguments(derivation: ReadyToolDerivation): Record<string, unknown>;
/** Format a human/diagnostic denial reason for any non-ready `ToolDerivation`. */
export declare function describeBlockedDerivation(derivation: BlockedToolDerivation): string;
/**
 * Deterministic dispatcher driving registered `SemanticTool`s strictly from Rust
 * `DynamicState::derive_tools` proofs, deduplicating by UUIDv5 `effectId` and folding
 * typed `SemanticFact`s back into the `UuidHamt` for multi-step READ → WRITE chaining.
 */
export declare class SemanticToolDispatcher {
    #private;
    constructor(options: {
        readonly engine: SemanticEngine;
        readonly tools: readonly (RegisteredSemanticTool | SemanticTool<Record<string, unknown>, unknown>)[];
        readonly effectStore?: SemanticEffectStore;
        readonly wrapExecute?: SemanticToolWrapper;
    });
    dispatch(options?: SemanticDispatchOptions): Promise<SemanticDispatchReport>;
}
/** Adapt a `SemanticTool` or `RegisteredSemanticTool` to the LiveKit `RoomTool` RPC surface. */
export declare function semanticToolAsRoomTool<TArgs extends Record<string, unknown> = Record<string, unknown>, TOutput = unknown>(tool: SemanticTool<TArgs, TOutput> | RegisteredSemanticTool, resolveContext: (args: RoomToolArguments) => SemanticToolContext): RoomTool;
