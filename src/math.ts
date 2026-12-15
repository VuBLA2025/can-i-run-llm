import type { DetectedHardware } from './hardware.js';

export type QuantKey = 'IQ4_XS' | 'Q4_K_M' | 'Q5_K_M' | 'Q6_K' | 'FP8' | 'Q8_0' | 'BF16';
export type KvQuantKey = 'FP16' | 'Q8_0' | 'Q4_0';
export type FitStatus = 'fits' | 'tight' | 'offload' | 'oom';

export interface ModelSpec {
  slug: string;
  name: string;
  family: string;
  hfRepo: string;
  paramsB: number;
  activeParamsB: number;
  numLayers: number;
  numKvHeads: number;
  headDim: number;
  kvLatentDim?: number;
  maxContext: number;
  ollamaTag: string;
  notes?: string;
}

export const QUANT_PROFILES: { key: QuantKey; bits: number }[] = [
  { key: 'IQ4_XS', bits: 4.3 },
  { key: 'Q4_K_M', bits: 4.85 },
  { key: 'Q5_K_M', bits: 5.69 },
  { key: 'Q6_K', bits: 6.56 },
  { key: 'FP8', bits: 8.0 },
  { key: 'Q8_0', bits: 8.5 },
  { key: 'BF16', bits: 16.0 },
];

export const KV_PROFILES: Record<KvQuantKey, { bits: number; flag: string }> = {
  FP16: { bits: 16, flag: 'f16' },
  Q8_0: { bits: 8, flag: 'q8_0' },
  Q4_0: { bits: 4, flag: 'q4_0' },
};

export interface VramResult {
  quant: QuantKey;
  kvQuant: KvQuantKey;
  contextTokens: number;
  weightsGb: number;
  kvCacheGb: number;
  overheadGb: number;
  totalVramGb: number;
  utilizationPct: number;
  status: FitStatus;
  statusLabel: string;
  estTokPerSec: number;
  isMoe: boolean;
  isMla: boolean;
  ollamaCmd: string;
  llamaCmd: string;
}

export function evaluateFit(
  model: ModelSpec,
  hw: DetectedHardware,
  quantKey: QuantKey = 'Q4_K_M',
  contextTokens = 16384,
  kvKey: KvQuantKey = 'FP16'
): VramResult {
  const q = QUANT_PROFILES.find((x) => x.key === quantKey) ?? QUANT_PROFILES[1];
  const kv = KV_PROFILES[kvKey] ?? KV_PROFILES.FP16;
  const ctx = Math.max(1024, Math.min(contextTokens, model.maxContext));

  const weightsGb = (model.paramsB * q.bits) / 8;
  const activeWeightsGb = (model.activeParamsB * q.bits) / 8;
  const isMla = typeof model.kvLatentDim === 'number' && model.kvLatentDim > 0;
  const kvBytesPerTok = isMla
    ? model.numLayers * (model.kvLatentDim as number) * (kv.bits / 8)
    : 2 * model.numLayers * model.numKvHeads * model.headDim * (kv.bits / 8);

  const kvCacheGb = (kvBytesPerTok * ctx) / 1e9;
  const overheadGb = 0.75 + 0.045 * Math.sqrt(model.paramsB) + (ctx >= 65536 ? 0.65 : 0.25);
  const totalVramGb = weightsGb + kvCacheGb + overheadGb;
  const utilizationPct = (totalVramGb / Math.max(hw.usableVramGb, 1)) * 100;

  let status: FitStatus = 'oom';
  let statusLabel = 'OUT OF VRAM';
  if (totalVramGb <= hw.usableVramGb * 0.92) {
    status = 'fits';
    statusLabel = 'FITS CLEANLY';
  } else if (totalVramGb <= hw.usableVramGb) {
    status = 'tight';
    statusLabel = 'TIGHT FIT';
  } else if (totalVramGb <= hw.usableVramGb * 1.35 && hw.source !== 'cpu-ram') {
    status = 'offload';
    statusLabel = 'CPU OFFLOAD';
  }

  let estTokPerSec = 0;
  const effectiveReadGb = activeWeightsGb + Math.min(kvCacheGb * 0.18, 4.0);
  if (status === 'fits' || status === 'tight') {
    estTokPerSec = Math.max(1, Math.round((hw.bandwidthGbS / Math.max(effectiveReadGb, 0.3)) * hw.efficiency));
  } else if (status === 'offload') {
    const spill = Math.min(1, (totalVramGb - hw.usableVramGb) / Math.max(totalVramGb, 1));
    const effBw = hw.bandwidthGbS * (1 - spill) * 0.25 + 32 * spill;
    estTokPerSec = Math.max(1, Math.round((effBw / Math.max(effectiveReadGb, 0.5)) * 0.45));
  }

  const kvEnv = kvKey === 'FP16' ? '' : `OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=${kv.flag} `;
  return {
    quant: q.key,
    kvQuant: kvKey,
    contextTokens: ctx,
    weightsGb: round2(weightsGb),
    kvCacheGb: round2(kvCacheGb),
    overheadGb: round2(overheadGb),
    totalVramGb: round2(totalVramGb),
    utilizationPct: round1(utilizationPct),
    status,
    statusLabel,
    estTokPerSec,
    isMoe: model.activeParamsB < model.paramsB * 0.95,
    isMla,
    ollamaCmd: `${kvEnv}ollama run ${model.ollamaTag}`,
    llamaCmd: `llama-server -hf ${model.hfRepo}:${q.key} -c ${ctx} -fa -ctk ${kv.flag} -ctv ${kv.flag} -ngl 99`,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
