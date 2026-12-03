// Minimal types for Chrome's built-in Prompt API (Gemini Nano, on-device),
// available to extensions from Chrome 138. Only what Curio uses. Older builds
// exposed inputUsage/inputQuota/measureInputUsage; newer ones contextUsage/
// contextWindow/measureContextUsage — both are optional here and feature-tested.

type LanguageModelAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

interface LanguageModelExpected {
  readonly type: 'text' | 'image' | 'audio';
  readonly languages?: readonly string[];
}

interface LanguageModelContentPart {
  readonly type: 'text' | 'image';
  readonly value: string | Blob;
}

interface LanguageModelMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string | readonly LanguageModelContentPart[];
}

interface LanguageModelMonitor extends EventTarget {
  addEventListener(type: 'downloadprogress', listener: (e: Event & { loaded: number }) => void): void;
}

interface LanguageModelCreateOptions {
  readonly initialPrompts?: readonly LanguageModelMessage[];
  readonly expectedInputs?: readonly LanguageModelExpected[];
  readonly expectedOutputs?: readonly LanguageModelExpected[];
  readonly temperature?: number;
  readonly topK?: number;
  readonly signal?: AbortSignal;
  readonly monitor?: (m: LanguageModelMonitor) => void;
}

interface LanguageModelParams {
  readonly defaultTopK: number;
  readonly maxTopK: number;
  readonly defaultTemperature: number;
  readonly maxTemperature: number;
}

interface LanguageModelSession {
  prompt(input: string | readonly LanguageModelMessage[], options?: { signal?: AbortSignal }): Promise<string>;
  promptStreaming(input: string | readonly LanguageModelMessage[], options?: { signal?: AbortSignal }): ReadableStream<string>;
  measureContextUsage?(input: string | readonly LanguageModelMessage[]): Promise<number>;
  measureInputUsage?(input: string | readonly LanguageModelMessage[]): Promise<number>;
  readonly contextUsage?: number;
  readonly contextWindow?: number;
  readonly inputUsage?: number;
  readonly inputQuota?: number;
  destroy(): void;
}

interface LanguageModelStatic {
  availability(options?: Omit<LanguageModelCreateOptions, 'initialPrompts' | 'monitor' | 'signal'>): Promise<LanguageModelAvailability>;
  create(options?: LanguageModelCreateOptions): Promise<LanguageModelSession>;
  params?(): Promise<LanguageModelParams | null>;
}

declare const LanguageModel: LanguageModelStatic | undefined;
