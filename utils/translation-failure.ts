/** Every way a batch can fail. See docs/behavior.md, Errors. */
export const FAILURE_TYPES = [
  'invalidKey',
  'insufficientCredits',
  'rateLimited',
  'http',
  'network',
  'badResponse',
] as const;
export type FailureType = (typeof FAILURE_TYPES)[number];

/** A batch failure as it travels from the background to the content script. */
export type Failure = { type: Exclude<FailureType, 'http'> } | { type: 'http'; status: number };

/** The error every failed batch rejects with. */
export class TranslationFailure extends Error {
  constructor(readonly failure: Failure) {
    super(failure.type === 'http' ? `http ${failure.status}` : failure.type);
    this.name = 'TranslationFailure';
  }
}

/** The failure behind `error`. An error that is not a typed failure counts as `network`. */
export function toFailure(error: unknown): Failure {
  return error instanceof TranslationFailure ? error.failure : { type: 'network' };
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
  if (!FAILURE_TYPES.some((known) => known === type)) return { type: 'network' };
  if (type === 'http') {
    return typeof candidate?.status === 'number'
      ? { type: 'http', status: candidate.status }
      : { type: 'network' };
  }
  return { type: type as Exclude<FailureType, 'http'> };
}
