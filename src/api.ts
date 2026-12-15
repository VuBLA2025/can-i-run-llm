import type { ModelSpec } from './math.js';

export const AIPICK_BASE_URL = (process.env.AIPICK_API_URL || 'https://aipick.tech').replace(/\/+$/, '');

export const OFFLINE_FALLBACK_MODELS: ModelSpec[] = [
  { slug: 'qwen3-4b', name: 'Qwen3 4B', family: 'Qwen', hfRepo: 'Qwen/Qwen3-4B', paramsB: 4.0, activeParamsB: 4.0, numLayers: 36, numKvHeads: 8, headDim: 128, maxContext: 32768, ollamaTag: 'qwen3:4b' },
  { slug: 'qwen3-8b', name: 'Qwen3 8B', family: 'Qwen', hfRepo: 'Qwen/Qwen3-8B', paramsB: 8.2, activeParamsB: 8.2, numLayers: 36, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'qwen3:8b' },
  { slug: 'qwen3-14b', name: 'Qwen3 14B', family: 'Qwen', hfRepo: 'Qwen/Qwen3-14B', paramsB: 14.8, activeParamsB: 14.8, numLayers: 40, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'qwen3:14b' },
  { slug: 'qwen3-30b-a3b', name: 'Qwen3 30B-A3B (MoE)', family: 'Qwen', hfRepo: 'Qwen/Qwen3-30B-A3B', paramsB: 30.5, activeParamsB: 3.3, numLayers: 48, numKvHeads: 4, headDim: 128, maxContext: 131072, ollamaTag: 'qwen3:30b-a3b' },
  { slug: 'qwen3-32b', name: 'Qwen3 32B', family: 'Qwen', hfRepo: 'Qwen/Qwen3-32B', paramsB: 32.8, activeParamsB: 32.8, numLayers: 64, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'qwen3:32b' },
  { slug: 'qwen2.5-coder-32b', name: 'Qwen2.5-Coder 32B', family: 'Qwen', hfRepo: 'Qwen/Qwen2.5-Coder-32B-Instruct', paramsB: 32.5, activeParamsB: 32.5, numLayers: 64, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'qwen2.5-coder:32b' },
  { slug: 'deepseek-r1-distill-14b', name: 'DeepSeek-R1 Distill 14B', family: 'DeepSeek', hfRepo: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-14B', paramsB: 14.8, activeParamsB: 14.8, numLayers: 48, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'deepseek-r1:14b' },
  { slug: 'deepseek-r1-distill-32b', name: 'DeepSeek-R1 Distill 32B', family: 'DeepSeek', hfRepo: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-32B', paramsB: 32.5, activeParamsB: 32.5, numLayers: 64, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'deepseek-r1:32b' },
  { slug: 'deepseek-r1-671b', name: 'DeepSeek-R1 671B (MoE MLA)', family: 'DeepSeek', hfRepo: 'deepseek-ai/DeepSeek-R1', paramsB: 671.0, activeParamsB: 37.0, numLayers: 61, numKvHeads: 128, headDim: 128, kvLatentDim: 576, maxContext: 131072, ollamaTag: 'deepseek-r1:671b' },
  { slug: 'llama-3.1-8b', name: 'Llama 3.1 8B', family: 'Llama', hfRepo: 'meta-llama/Llama-3.1-8B-Instruct', paramsB: 8.03, activeParamsB: 8.03, numLayers: 32, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'llama3.1:8b' },
  { slug: 'llama-3.3-70b', name: 'Llama 3.3 70B', family: 'Llama', hfRepo: 'meta-llama/Llama-3.3-70B-Instruct', paramsB: 70.6, activeParamsB: 70.6, numLayers: 80, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'llama3.3:70b' },
  { slug: 'gemma-3-27b', name: 'Gemma 3 27B', family: 'Gemma', hfRepo: 'google/gemma-3-27b-it', paramsB: 27.4, activeParamsB: 27.4, numLayers: 62, numKvHeads: 16, headDim: 128, maxContext: 131072, ollamaTag: 'gemma3:27b' },
  { slug: 'devstral-24b', name: 'Devstral Small 24B', family: 'Mistral', hfRepo: 'mistralai/Devstral-Small-2505', paramsB: 24.0, activeParamsB: 24.0, numLayers: 40, numKvHeads: 8, headDim: 128, maxContext: 131072, ollamaTag: 'devstral:24b' },
];

export async function fetchOpenModelsCatalog(): Promise<{ models: ModelSpec[]; online: boolean }> {
  try {
    const res = await fetch(`${AIPICK_BASE_URL}/api/models`, {
      headers: { Accept: 'application/json', 'User-Agent': 'can-i-run-llm-cli/1.0' },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { openModels?: ModelSpec[] };
    if (Array.isArray(data.openModels) && data.openModels.length > 0) {
      return { models: data.openModels, online: true };
    }
  } catch {
    // offline fallback
  }
  return { models: OFFLINE_FALLBACK_MODELS, online: false };
}

export async function resolveModelQuery(
  query: string
): Promise<{ model: ModelSpec | null; online: boolean; error?: string }> {
  const clean = query.trim();
  const { models, online } = await fetchOpenModelsCatalog();

  const lower = clean.toLowerCase().replace(/^https?:\/\/(www\.)?huggingface\.co\//i, '');
  const exact = models.find(
    (m) =>
      m.slug.toLowerCase() === lower ||
      m.hfRepo.toLowerCase() === lower ||
      m.name.toLowerCase() === lower ||
      m.ollamaTag.toLowerCase() === lower
  );
  if (exact) return { model: exact, online };

  // Fuzzy match short names like "qwen3-32b" or "llama 70b"
  if (!clean.includes('/')) {
    const norm = lower.replace(/[^a-z0-9]+/g, '');
    const fuzzy = models.find(
      (m) =>
        m.slug.replace(/[^a-z0-9]+/g, '').includes(norm) ||
        m.name.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(norm)
    );
    if (fuzzy) return { model: fuzzy, online };
  }

  // Live HuggingFace inspection via aipick.tech
  if (clean.includes('/')) {
    try {
      const res = await fetch(`${AIPICK_BASE_URL}/api/hf-inspect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'can-i-run-llm-cli/1.0' },
        body: JSON.stringify({ repo: clean }),
        signal: AbortSignal.timeout(12_000),
      });
      const data = (await res.json()) as { ok: boolean; model?: ModelSpec; error?: string };
      if (data.ok && data.model) {
        return { model: data.model, online: true };
      }
      return { model: null, online: true, error: data.error || `HuggingFace repo "${clean}" not found.` };
    } catch (err) {
      return {
        model: null,
        online: false,
        error: `Could not reach ${AIPICK_BASE_URL}/api/hf-inspect (${err instanceof Error ? err.message : String(err)})`,
      };
    }
  }

  return {
    model: null,
    online,
    error: `Model "${clean}" not in quick catalog. Try a HuggingFace repo ID like "Qwen/Qwen3-32B" or "unsloth/Qwen3-14B-GGUF".`,
  };
}
