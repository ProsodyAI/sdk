import type { ProsodyEvent, ProsodyEventType } from './types.js';
export declare function isProsodyEventType(type: string): type is ProsodyEventType;
type EventInput = string | Uint8Array | ArrayBuffer | Record<string, unknown>;
export declare function parseProsodyEvent(input: EventInput): ProsodyEvent;
export {};
