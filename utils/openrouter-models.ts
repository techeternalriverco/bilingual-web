export const MODELS_URL = 'https://openrouter.ai/api/v1/models';

export interface ModelInfo {
  id: string;
  name: string;
}

/** Fetches OpenRouter's public model list. Rejects on a network error or a non-OK response. */
export async function fetchModels(): Promise<ModelInfo[]> {
  const response = await fetch(MODELS_URL);
  if (!response.ok) throw new Error(`Model list request failed: ${response.status}`);
  const body: unknown = await response.json();
  const entries = (body as { data?: unknown }).data;
  if (!Array.isArray(entries)) throw new Error('Model list response has no data array');
  return entries.flatMap((entry: { id?: unknown; name?: unknown }) =>
    typeof entry?.id === 'string'
      ? [{ id: entry.id, name: typeof entry.name === 'string' ? entry.name : entry.id }]
      : [],
  );
}
