export const MODELS_URL = 'https://openrouter.ai/api/v1/models';

export interface ModelInfo {
  id: string;
  name: string;
}

/** Fetches OpenRouter's public model list. Rejects on a network error or a non-OK response. */
export async function fetchModels(): Promise<ModelInfo[]> {
  const response = await fetch(MODELS_URL);
  if (!response.ok) throw new Error(`Model list request failed: ${response.status}`);
  const body = (await response.json()) as { data: ModelInfo[] };
  return body.data.map(({ id, name }) => ({ id, name }));
}
