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

export type ToolDerivation =
  | ReadyToolDerivation
  | NeedsArgumentDerivation
  | NeedsGroundingDerivation
  | BlockedByRequirementDerivation
  | BlockedByMonitorDerivation;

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
  recordToolEffect(
    taskId: string,
    effectId: string,
    ok: boolean,
    facts?: readonly SemanticFact[],
  ): string;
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

export interface SemanticTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
> {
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
export function defineSemanticTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
>(tool: SemanticTool<TArgs, TOutput>): RegisteredSemanticTool {
  const registered: RegisteredSemanticTool = {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    effect: tool.effect,
    execute: (args, ctx) => tool.execute(args as TArgs, ctx),
  };
  if (tool.toSemanticFacts !== undefined) {
    const project = tool.toSemanticFacts.bind(tool);
    return {
      ...registered,
      toSemanticFacts: (output, ctx) => project(output as TOutput, ctx),
    };
  }
  return registered;
}

export interface SemanticEffectStore {
  has(effectId: string): boolean | Promise<boolean>;
  mark(effectId: string): void | Promise<void>;
}

export type SemanticToolWrapper = (
  ctx: SemanticToolContext & { readonly tool: string; readonly args: Record<string, unknown> },
  next: () => Promise<unknown>,
) => Promise<unknown>;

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string') {
    throw new Error(`Expected string for "${key}" in ToolDerivation payload`);
  }
  return value;
}

function strArray(record: Record<string, unknown>, key: string): string[] {
  const value = record[key];
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
    throw new Error(`Expected string[] for "${key}" in ToolDerivation payload`);
  }
  return value;
}

function parseBoundArgument(raw: unknown): BoundArgument {
  if (!isRecord(raw)) throw new Error('BoundArgument must be an object');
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
export function parseToolDerivations(input: string | unknown): ToolDerivation[] {
  const decoded: unknown = typeof input === 'string' ? JSON.parse(input) : input;
  if (!Array.isArray(decoded)) {
    throw new Error('ToolDerivation payload must be an array');
  }
  return decoded.map((entry): ToolDerivation => {
    if (!isRecord(entry)) throw new Error('ToolDerivation entry must be an object');
    const status = str(entry, 'status');
    switch (status) {
      case 'ready': {
        const rawArgs = entry.arguments;
        if (!isRecord(rawArgs)) throw new Error('Ready ToolDerivation requires arguments object');
        const args: Record<string, BoundArgument> = {};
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
export function resolvedToolArguments(derivation: ReadyToolDerivation): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const [parameter, bound] of Object.entries(derivation.arguments)) {
    args[parameter] = bound.resolved;
  }
  return args;
}

/** Format a human/diagnostic denial reason for any non-ready `ToolDerivation`. */
export function describeBlockedDerivation(derivation: BlockedToolDerivation): string {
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
  readonly #engine: SemanticEngine;
  readonly #tools = new Map<string, RegisteredSemanticTool>();
  readonly #effects: SemanticEffectStore;
  readonly #wrap?: SemanticToolWrapper;

  constructor(options: {
    readonly engine: SemanticEngine;
    readonly tools: readonly (RegisteredSemanticTool | SemanticTool<Record<string, unknown>, unknown>)[];
    readonly effectStore?: SemanticEffectStore;
    readonly wrapExecute?: SemanticToolWrapper;
  }) {
    this.#engine = options.engine;
    for (const tool of options.tools) {
      this.#tools.set(tool.name, tool);
    }
    const seen = new Set<string>();
    this.#effects = options.effectStore ?? {
      has: (id) => seen.has(id),
      mark: (id) => {
        seen.add(id);
      },
    };
    this.#wrap = options.wrapExecute;
  }

  async dispatch(options: SemanticDispatchOptions = {}): Promise<SemanticDispatchReport> {
    const sessionOnly = options.sessionOnly ?? true;
    const maxRounds = Math.max(1, options.maxRounds ?? 4);
    const stateRootBefore = this.#engine.stateRoot();
    const executed: ExecutedSemanticTool[] = [];
    const skippedDuplicates: string[] = [];
    let blocked: BlockedToolDerivation[] = [];
    let rounds = 0;

    for (let round = 0; round < maxRounds; round += 1) {
      rounds += 1;
      const derivations = this.#engine.deriveTools(sessionOnly);
      const ready: ReadyToolDerivation[] = [];
      blocked = [];
      for (const derivation of derivations) {
        if (derivation.status === 'ready') ready.push(derivation);
        else blocked.push(derivation);
      }

      let progressed = false;
      for (const derivation of ready) {
        if (await this.#effects.has(derivation.effectId)) {
          skippedDuplicates.push(derivation.effectId);
          continue;
        }
        const tool = this.#tools.get(derivation.tool);
        if (tool === undefined) continue;

        const args = resolvedToolArguments(derivation);
        const ctx: SemanticToolContext = {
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
        let output: unknown;
        let error: string | undefined;
        let facts: readonly SemanticFact[] = [];
        try {
          output = this.#wrap ? await this.#wrap({ ...ctx, tool: tool.name, args }, run) : await run();
          if (tool.toSemanticFacts !== undefined) {
            facts = tool.toSemanticFacts(output, ctx);
          }
        } catch (cause) {
          ok = false;
          error = cause instanceof Error ? cause.message : String(cause);
        }

        await this.#effects.mark(derivation.effectId);
        const stateRootAfter =
          this.#engine.recordToolResult !== undefined && facts.length === 0 && ok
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

      if (!progressed) break;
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
export function semanticToolAsRoomTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
>(
  tool: SemanticTool<TArgs, TOutput> | RegisteredSemanticTool,
  resolveContext: (args: RoomToolArguments) => SemanticToolContext,
): RoomTool {
  return {
    definition: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
    run: async (args) => {
      const result = await tool.execute(args as TArgs, resolveContext(args));
      return typeof result === 'string' ? result : JSON.stringify(result);
    },
  };
}
