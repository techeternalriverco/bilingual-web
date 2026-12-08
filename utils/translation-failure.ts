const FAILURE_TYPES = [
  'invalidKey',
  'insufficientCredits',
  'rateLimited',
  'http',
  'network',
  'badResponse',
] as const;
type FailureType = (typeof FAILURE_TYPES)[number];
type PlainFailureType = Exclude<FailureType, 'http'>;

export type Failure = { type: PlainFailureType } | { type: 'http'; status: number };

export class TranslationFailure extends Error {
  constructor(readonly failure: Failure) {
    super(failure.type === 'http' ? `http ${failure.status}` : failure.type);
    this.name = 'TranslationFailure';
  }
}

export function toFailure(error: unknown): Failure {
  return error instanceof TranslationFailure ? error.failure : { type: 'network' };
}

export function failureForStatus(status: number): Failure {
  if (status === 401 || status === 403) return { type: 'invalidKey' };
  if (status === 402) return { type: 'insufficientCredits' };
  if (status === 429) return { type: 'rateLimited' };
  return { type: 'http', status };
}

export function parseFailure(value: unknown): Failure {
  const candidate = value as { type?: unknown; status?: unknown } | null | undefined;
  const type = candidate?.type;
  if (!FAILURE_TYPES.some((known) => known === type)) return { type: 'network' };
  if (type === 'http') {
    return typeof candidate?.status === 'number'
      ? { type: 'http', status: candidate.status }
      : { type: 'network' };
  }
  return { type: type as PlainFailureType };
}
