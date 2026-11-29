/** FormData builders for audio uploads. */
/** Accepted audio inputs for batch analysis and enrollment. */
export type AudioInput = string | Buffer | Uint8Array | Blob | ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>;
export interface AudioFormOptions {
    filename?: string;
}
/** Whether an audio input names a recording by URL. */
export declare function isAudioUrl(audio: AudioInput): audio is string;
/**
 * Build the multipart body for one uploaded recording: a local path, Buffer,
 * Uint8Array, Blob/File, ReadableStream, or AsyncIterable (including Node.js
 * `fs.ReadStream`). Preserves the local file's basename or `File.name` so the
 * server sees its original extension (`.wav`, `.mp3`, `.m4a`, `.flac`, `.ogg`).
 * A URL is not an upload; the client sends it to the URL route.
 */
export declare function audioFormData(audio: AudioInput, options?: AudioFormOptions): Promise<FormData>;
