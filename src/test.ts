import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { OFFLINE_FALLBACK_MODELS } from './api.js';
import { parseAppleSilicon, parseNvidiaSmiOutput, resolveManualGpu } from './hardware.js';
import { evaluateFit } from './math.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.join(__dirname, 'cli.js');

test('parseNvidiaSmiOutput detects single and dual NVIDIA GPUs', () => {
  const single = parseNvidiaSmiOutput('NVIDIA GeForce RTX 4090, 24564\n');
  assert.ok(single);
  assert.equal(single.gpuCount, 1);
  assert.equal(single.bandwidthGbS, 1008);
  assert.ok(single.usableVramGb > 22 && single.usableVramGb < 24);

  const dual = parseNvidiaSmiOutput('NVIDIA GeForce RTX 3090, 24576\nNVIDIA GeForce RTX 3090, 24576\n');
  assert.ok(dual);
  assert.equal(dual.gpuCount, 2);
  assert.equal(dual.totalMemoryGb, 48);
  assert.equal(dual.slug, 'dual-rtx-3090-48gb');
});

test('parseAppleSilicon calculates 75% unified memory GPU pool & bandwidth', () => {
  const mac = parseAppleSilicon('Apple M4 Max', 64 * 1024 ** 3);
  assert.ok(mac);
  assert.equal(mac.usableVramGb, 48);
  assert.equal(mac.bandwidthGbS, 546);
  assert.equal(mac.slug, 'macbook-pro-m4-max-64gb');
});

test('MoE active-parameter decode speed beats dense model of similar VRAM', () => {
  const rtx4090 = resolveManualGpu('rtx-4090');
  const moe = OFFLINE_FALLBACK_MODELS.find((m) => m.slug === 'qwen3-30b-a3b')!;
  const dense = OFFLINE_FALLBACK_MODELS.find((m) => m.slug === 'qwen3-32b')!;

  const moeEst = evaluateFit(moe, rtx4090, 'Q4_K_M', 16384, 'FP16');
  const denseEst = evaluateFit(dense, rtx4090, 'Q4_K_M', 16384, 'FP16');

  assert.equal(moeEst.isMoe, true);
  assert.equal(denseEst.isMoe, false);
  assert.ok(moeEst.estTokPerSec > denseEst.estTokPerSec * 4, `Expected MoE (${moeEst.estTokPerSec}) >> Dense (${denseEst.estTokPerSec})`);
});

test('DeepSeek MLA compressed KV-cache stays tiny at 128K context', () => {
  const studio512 = resolveManualGpu('512');
  const r1 = OFFLINE_FALLBACK_MODELS.find((m) => m.slug === 'deepseek-r1-671b')!;
  const est = evaluateFit(r1, studio512, 'IQ4_XS', 131072, 'FP16');
  assert.equal(est.isMla, true);
  assert.ok(est.kvCacheGb < 12, `Expected compressed MLA KV cache < 12 GB, got ${est.kvCacheGb}`);
  assert.equal(est.status, 'fits');
});

test('CLI emits valid JSON for live aipick.tech lookup', () => {
  const out = execFileSync(process.execPath, [CLI_PATH, 'qwen3-32b', '--gpu', 'rtx-4090', '--ctx', '16k', '--json'], {
    encoding: 'utf8',
    timeout: 15_000,
  });
  const parsed = JSON.parse(out) as { ok: boolean; model: { slug: string }; estimates: { quant: string }[]; webUrl: string };
  assert.equal(parsed.ok, true);
  assert.equal(parsed.model.slug, 'qwen3-32b');
  assert.ok(parsed.estimates.length >= 6);
  assert.ok(parsed.webUrl.startsWith('https://aipick.tech/vram/'));
});
