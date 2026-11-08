/** Why a batch failed. See docs/behavior.md, Errors. */
export type FailureType =
  | 'invalidKey'
  | 'insufficientCredits'
  | 'rateLimited'
  | 'http'
  | 'network'
  | 'badResponse';

/** A batch failure as it travels from the background to the content script. */
export type Failure = { type: Exclude<FailureType, 'http'> } | { type: 'http'; status: number };

const FAILURE_TYPES: readonly FailureType[] = [
  'invalidKey',
  'insufficientCredits',
  'rateLimited',
  'http',
  'network',
  'badResponse',
];

/** The error every failed batch rejects with. Its fields are the `Failure`. */
export class TranslationFailure extends Error {
  readonly type: FailureType;
  readonly status?: number;

  constructor(failure: Failure) {
    super(failure.type === 'http' ? `http ${failure.status}` : failure.type);
    this.name = 'TranslationFailure';
    this.type = failure.type;
    if (failure.type === 'http') this.status = failure.status;
  }

  toFailure(): Failure {
    return this.type === 'http'
      ? { type: 'http', status: this.status ?? 0 }
      : { type: this.type };
  }
}

/** Maps a non-2xx OpenRouter status to its failure. */
export function failureForStatus(status: number): Failure {
  if (status === 401 || status === 403) return { type: 'invalidKey' };
  if (status === 402) return { type: 'insufficientCredits' };
  if (status === 429) return { type: 'rateLimited' };
  return { type: 'http', status };
}

/** Reads a failure sent over messaging. Anything missing or unrecognised counts as `network`. */
export function parseFailure(value: unknown): Failure {
  const candidate = value as { type?: unknown; status?: unknown } | null | undefined;
  const type = candidate?.type;
  if (typeof type !== 'string' || !FAILURE_TYPES.includes(type as FailureType)) {
    return { type: 'network' };
  }
  if (type === 'http') {
    return typeof candidate?.status === 'number'
      ? { type: 'http', status: candidate.status }
      : { type: 'network' };
  }
  return { type: type as Exclude<FailureType, 'http'> };
}
