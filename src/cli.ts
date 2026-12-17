#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AIPICK_BASE_URL, fetchOpenModelsCatalog, resolveModelQuery } from './api.js';
import { detectLocalHardware } from './hardware.js';
import { QUANT_PROFILES, evaluateFit, type KvQuantKey, type QuantKey } from './math.js';

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  orange: '\x1b[38;5;208m',
  red: '\x1b[31m',
};

function colorStatus(status: string, label: string): string {
  if (status === 'fits') return `${C.green}${C.bold}${label}${C.reset}`;
  if (status === 'tight') return `${C.yellow}${C.bold}${label}${C.reset}`;
  if (status === 'offload') return `${C.orange}${C.bold}${label}${C.reset}`;
  return `${C.red}${C.bold}${label}${C.reset}`;
}

function pad(str: string, width: number): string {
  const plain = str.replace(/\x1b\[[0-9;]*m/g, '');
  return str + ' '.repeat(Math.max(0, width - plain.length));
}

export function parseArgs(argv: string[]) {
  const positional: string[] = [];
  let gpu: string | undefined;
  let ctx = 16384;
  let kv: KvQuantKey = 'FP16';
  let quant: QuantKey | undefined;
  let json = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') help = true;
    else if (arg === '--json') json = true;
    else if (arg === '--gpu' && argv[i + 1]) gpu = argv[++i];
    else if (arg === '--ctx' && argv[i + 1]) {
      const raw = argv[++i].toLowerCase();
      ctx = raw.endsWith('k') ? Math.round(Number.parseFloat(raw) * 1024) : Number.parseInt(raw, 10);
    } else if (arg === '--kv' && argv[i + 1]) {
      const k = argv[++i].toUpperCase();
      if (k === 'FP16' || k === 'Q8_0' || k === 'Q4_0') kv = k;
    } else if (arg === '--quant' && argv[i + 1]) {
      quant = argv[++i].toUpperCase() as QuantKey;
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  return {
    modelQuery: positional[0],
    gpu,
    ctx: Number.isFinite(ctx) && ctx >= 1024 ? ctx : 16384,
    kv,
    quant,
    json,
    help,
  };
}

function printHelp() {
  console.log(`
${C.cyan}${C.bold}can-i-run-llm${C.reset} — Exact GQA/MLA KV-Cache VRAM & MoE tok/s Checker (powered by ${AIPICK_BASE_URL})

${C.bold}USAGE${C.reset}
  npx can-i-run-llm [model-or-hf-repo] [options]
  npx github:VuBLA2025/can-i-run-llm Qwen/Qwen3-32B

${C.bold}EXAMPLES${C.reset}
  can-i-run-llm                                  Auto-detect GPU/Mac & list best fitting models
  can-i-run-llm qwen3-32b                        Full quantization table for Qwen3 32B
  can-i-run-llm unsloth/Qwen3-14B-GGUF --ctx 32k Live HuggingFace GGUF inspection at 32K ctx
  can-i-run-llm deepseek-r1-671b --gpu m3-ultra-192 --kv Q8_0
  can-i-run-llm qwen3-30b-a3b --gpu rtx-4090 --json

${C.bold}OPTIONS${C.reset}
  --gpu <preset|GB>   Override GPU (rtx-3060, rtx-4090, rtx-5090, m4-max-64, a40, h100, or GB number)
  --ctx <tokens>      Context window (e.g. 8k, 16k, 32k, 128k; default: 16k)
  --kv <FP16|Q8_0|Q4_0>  KV-cache precision (default: FP16)
  --quant <format>    Filter single quant (IQ4_XS, Q4_K_M, Q5_K_M, Q6_K, FP8, Q8_0, BF16)
  --json              Emit machine-readable JSON output
  -h, --help          Show this help
`);
}

async function run() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const hw = detectLocalHardware(opts.gpu);

  // Mode 1: No model specified -> recommend best fitting models for this machine
  if (!opts.modelQuery) {
    const { models, online } = await fetchOpenModelsCatalog();
    const ranked = models
      .map((m) => ({ model: m, est: evaluateFit(m, hw, opts.quant || 'Q4_K_M', opts.ctx, opts.kv) }))
      .filter((x) => x.est.status === 'fits' || x.est.status === 'tight')
      .sort((a, b) => b.model.paramsB - a.model.paramsB)
      .slice(0, 10);

    if (opts.json) {
      console.log(JSON.stringify({ hardware: hw, contextTokens: opts.ctx, kvQuant: opts.kv, online, recommended: ranked }, null, 2));
      return;
    }

    console.log(`\n${C.cyan}${C.bold}aipick.tech${C.reset} · Detected Hardware: ${C.bold}${hw.name}${C.reset}`);
    console.log(`${C.dim}Usable VRAM: ${hw.usableVramGb} GB · Bandwidth: ${hw.bandwidthGbS} GB/s · Context: ${Math.round(opts.ctx / 1024)}K · KV: ${opts.kv}${C.reset}\n`);

    if (ranked.length === 0) {
      console.log(`${C.yellow}No built-in models fit cleanly at Q4_K_M (${Math.round(opts.ctx / 1024)}K ctx). Try --ctx 4k or a cloud GPU at ${AIPICK_BASE_URL}/vram${C.reset}\n`);
      return;
    }

    console.log(
      `${C.bold}${pad('MODEL', 30)} ${pad('VRAM', 9)} ${pad('KV CACHE', 10)} ${pad('STATUS', 14)} ${pad('EST. SPEED', 12)}${C.reset}`
    );
    console.log('-'.repeat(79));
    for (const { model, est } of ranked) {
      console.log(
        `${pad(model.name.slice(0, 29), 30)} ${pad(`${est.totalVramGb.toFixed(1)} GB`, 9)} ${pad(`${est.kvCacheGb.toFixed(2)} GB`, 10)} ${pad(colorStatus(est.status, est.statusLabel), 14)} ~${est.estTokPerSec} tok/s`
      );
    }
    console.log(`\n${C.dim}Inspect any HuggingFace repo: can-i-run-llm <org/model> · Interactive matrix: ${AIPICK_BASE_URL}${C.reset}\n`);
    return;
  }

  // Mode 2: Inspect specific model / HuggingFace repo
  const resolved = await resolveModelQuery(opts.modelQuery);
  if (!resolved.model) {
    if (opts.json) {
      console.log(JSON.stringify({ ok: false, error: resolved.error }, null, 2));
    } else {
      console.error(`${C.red}Error:${C.reset} ${resolved.error}`);
    }
    process.exitCode = 1;
    return;
  }

  const model = resolved.model;
  const quantsToRun = opts.quant ? QUANT_PROFILES.filter((q) => q.key === opts.quant) : QUANT_PROFILES;
  const rows = quantsToRun.map((q) => evaluateFit(model, hw, q.key, opts.ctx, opts.kv));
  const bestRow = rows.find((r) => r.quant === 'Q4_K_M') ?? rows[0];
  const webUrl = `${AIPICK_BASE_URL}/vram/${model.slug}-on-${hw.slug}`;

  if (opts.json) {
    console.log(JSON.stringify({ ok: true, hardware: hw, model, webUrl, estimates: rows }, null, 2));
    return;
  }

  const archSummary = `${model.paramsB}B total${bestRow.isMoe ? ` (${model.activeParamsB}B active MoE)` : ' dense'} · ${model.numLayers}L · ${bestRow.isMla ? `MLA ${model.kvLatentDim}d` : `GQA ${model.numKvHeads} KV heads × ${model.headDim}d`}`;
  console.log(`\n${C.cyan}${C.bold}${model.name}${C.reset} ${C.dim}(${model.hfRepo})${C.reset}`);
  console.log(`${C.dim}Architecture: ${archSummary}${C.reset}`);
  console.log(`Hardware: ${C.bold}${hw.name}${C.reset} (${hw.usableVramGb} GB usable @ ${hw.bandwidthGbS} GB/s) · ${Math.round(opts.ctx / 1024)}K ctx · ${opts.kv} KV\n`);

  console.log(
    `${C.bold}${pad('QUANT', 9)} ${pad('WEIGHTS', 10)} ${pad('KV CACHE', 10)} ${pad('TOTAL', 10)} ${pad('USED', 8)} ${pad('STATUS', 14)} ${pad('EST. SPEED', 12)}${C.reset}`
  );
  console.log('-'.repeat(79));
  for (const r of rows) {
    console.log(
      `${pad(r.quant, 9)} ${pad(`${r.weightsGb.toFixed(1)} GB`, 10)} ${pad(`${r.kvCacheGb.toFixed(2)} GB`, 10)} ${pad(`${r.totalVramGb.toFixed(1)} GB`, 10)} ${pad(`${r.utilizationPct}%`, 8)} ${pad(colorStatus(r.status, r.statusLabel), 14)} ${r.estTokPerSec > 0 ? `~${r.estTokPerSec} tok/s` : 'OOM'}`
    );
  }

  console.log(`\n${C.bold}Quick Launch (${bestRow.quant}):${C.reset}`);
  console.log(`  Ollama:    ${C.cyan}${bestRow.ollamaCmd}${C.reset}`);
  console.log(`  llama.cpp: ${C.cyan}${bestRow.llamaCmd}${C.reset}`);
  if (bestRow.status === 'oom' || bestRow.status === 'offload') {
    console.log(
      `\n${C.yellow}VRAM Tip:${C.reset} Try ${C.cyan}--kv Q8_0${C.reset} (cuts KV cache ~50%), lower ${C.cyan}--ctx${C.reset}, or compare cloud GPUs & serverless APIs:`
    );
    console.log(`  ${C.cyan}${webUrl}${C.reset}\n`);
  } else {
    console.log(`\n${C.dim}Full GPU comparison, cloud GPU prices & API radar → ${webUrl}${C.reset}\n`);
  }
}

function isDirectCliExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return process.argv[1].endsWith('cli.js') || process.argv[1].endsWith('can-i-run-llm');
  }
}

if (isDirectCliExecution()) {
  run().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
