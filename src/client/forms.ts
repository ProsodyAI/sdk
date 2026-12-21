/** FormData builders for audio uploads. */

/** Accepted audio inputs for batch analysis and enrollment. */
export type AudioInput =
  | string
  | Buffer
  | Uint8Array
  | Blob
  | ReadableStream<Uint8Array>
  | AsyncIterable<Uint8Array>;

export interface AudioFormOptions {
  filename?: string;
}

/** Whether an audio input names a recording by URL. */
export function isAudioUrl(audio: AudioInput): audio is string {
  return typeof audio === 'string' && /^https?:\/\//i.test(audio);
}

/**
 * Build the multipart body for one uploaded recording: a local path, Buffer,
 * Uint8Array, Blob/File, ReadableStream, or AsyncIterable (including Node.js
 * `fs.ReadStream`). Preserves the local file's basename or `File.name` so the
 * server sees its original extension (`.wav`, `.mp3`, `.m4a`, `.flac`, `.ogg`).
 * A URL is not an upload; the client sends it to the URL route.
 */
export async function audioFormData(
  audio: AudioInput,
  options: AudioFormOptions = {},
): Promise<FormData> {
  const formData = new FormData();
  if (typeof audio === 'string') {
    if (isAudioUrl(audio)) {
      throw new Error('This endpoint requires an uploaded audio file');
    }
    const [fs, path] = await Promise.all([import('fs'), import('path')]);
    const buffer = fs.readFileSync(audio);
    const filename = options.filename ?? (path.basename(audio) || 'audio.wav');
    formData.append('file', new Blob([new Uint8Array(buffer)]), filename);
    return formData;
  }
  if (audio instanceof Uint8Array) {
    const filename = options.filename ?? 'audio.wav';
    formData.append('file', new Blob([new Uint8Array(audio)]), filename);
    return formData;
  }
  if (audio instanceof Blob) {
    const fileName = 'name' in audio && typeof (audio as { name?: unknown }).name === 'string'
      ? (audio as { name: string }).name
      : undefined;
    const filename = options.filename ?? (fileName || 'audio.wav');
    formData.append('file', audio, filename);
    return formData;
  }
  // ReadableStream<Uint8Array> or AsyncIterable<Uint8Array> (e.g. fs.createReadStream)
  const bytes = await readAllBytes(audio);
  let streamFilename: string | undefined;
  const rawPath = (audio as { path?: unknown }).path;
  if (typeof rawPath === 'string' && rawPath.length > 0) {
    const path = await import('path');
    streamFilename = path.basename(rawPath) || undefined;
  }
  const filename = options.filename ?? streamFilename ?? 'audio.wav';
  formData.append('file', new Blob([bytes]), filename);
  return formData;
}

async function readAllBytes(
  source: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>,
): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let total = 0;

  if (typeof (source as ReadableStream<Uint8Array>).getReader === 'function') {
    const reader = (source as ReadableStream<Uint8Array>).getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const part = value instanceof Uint8Array ? value : new Uint8Array(value);
          chunks.push(part);
          total += part.byteLength;
        }
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    for await (const chunk of source as AsyncIterable<Uint8Array>) {
      const part = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      chunks.push(part);
      total += part.byteLength;
    }
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}
