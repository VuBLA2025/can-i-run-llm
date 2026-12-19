# can-i-run-llm

**Zero-dependency CLI to check if your local GPU or Apple Silicon Mac can run any HuggingFace LLM** — with exact **GQA / DeepSeek MLA KV-cache** VRAM math and **MoE active-parameter `tok/s`** estimates, powered by [aipick.tech](https://aipick.tech).

Unlike naive `params * 0.7` estimators, `can-i-run-llm` reads real transformer architectures (`num_hidden_layers`, `num_key_value_heads`, `head_dim`, DeepSeek `kv_lora_rank`, and MoE `num_experts_per_tok`) straight from HuggingFace via [aipick.tech](https://aipick.tech/api/models) — including **GGUF quantized repos** (`unsloth/*`, `bartowski/*`).

## Quick Start (Zero Install)

Run directly with Node.js 20+:

```bash
# Auto-detect your local GPU / Apple Silicon & show best-fitting models
npx can-i-run-llm

# Check a specific model across IQ4_XS .. BF16
npx can-i-run-llm qwen3-32b

# Inspect ANY HuggingFace repo or GGUF live (auto-resolves base config.json)
npx can-i-run-llm unsloth/Qwen3-14B-GGUF --ctx 32k --kv Q8_0

# Simulate target hardware before buying a GPU or Mac
npx can-i-run-llm deepseek-r1-671b --gpu m3-ultra-192 --kv Q8_0
```

Or run straight from GitHub without npm:

```bash
npx github:VuBLA2025/can-i-run-llm Qwen/Qwen3-30B-A3B
```

## Example Output

```text
Qwen3 32B (Qwen/Qwen3-32B)
Architecture: 32.8B total dense · 64L · GQA 8 KV heads × 128d
Hardware: NVIDIA RTX 4090 24GB (23.3 GB usable @ 1008 GB/s) · 16K ctx · FP16 KV

QUANT     WEIGHTS    KV CACHE   TOTAL      USED     STATUS         EST. SPEED
-------------------------------------------------------------------------------
IQ4_XS    17.6 GB    4.29 GB    22.9 GB    98.4%    TIGHT FIT      ~40 tok/s
Q4_K_M    19.9 GB    4.29 GB    25.2 GB    108.1%   CPU OFFLOAD    ~15 tok/s
Q5_K_M    23.3 GB    4.29 GB    28.6 GB    122.9%   CPU OFFLOAD    ~8 tok/s
Q8_0      34.9 GB    4.29 GB    40.2 GB    172.5%   OUT OF VRAM    OOM

Quick Launch (Q4_K_M):
  Ollama:    ollama run qwen3:32b
  llama.cpp: llama-server -hf Qwen/Qwen3-32B:Q4_K_M -c 16384 -fa -ctk f16 -ctv f16 -ngl 99

Full GPU comparison, cloud GPU prices & API radar → https://aipick.tech/vram/qwen3-32b-on-rtx-4090-24gb
```

## Options

| Flag | Description | Default |
|---|---|---|
| `--gpu <preset\|GB>` | Override detected GPU (`rtx-3060`, `rtx-4090`, `rtx-5090`, `2x-3090`, `m4-max-64`, `m3-ultra-192`, `a40`, `a100`, `h100`, or VRAM GB number) | Auto-detect (`nvidia-smi` / `sysctl` / WMI / RAM) |
| `--ctx <tokens>` | Context length (`4k`, `8k`, `16k`, `32k`, `64k`, `128k`) | `16k` |
| `--kv <precision>` | KV-cache precision (`FP16`, `Q8_0`, `Q4_0`) | `FP16` |
| `--quant <format>` | Single quantization row (`IQ4_XS`, `Q4_K_M`, `Q5_K_M`, `Q6_K`, `FP8`, `Q8_0`, `BF16`) | All |
| `--json` | Emit structured JSON for CI scripts & bots | `false` |

## Powered by aipick.tech

- Interactive VRAM & Cloud GPU Picker: [https://aipick.tech](https://aipick.tech)
- All 840+ Model × GPU VRAM Matrices: [https://aipick.tech/vram](https://aipick.tech/vram)
- Best LLMs for 24GB GPUs (RTX 4090 / RTX 3090 Guide): [https://aipick.tech/pick/best-llm-for-24gb-rtx-4090-3090](https://aipick.tech/pick/best-llm-for-24gb-rtx-4090-3090)
- Live Multi-Provider OpenRouter API Price Radar: [https://aipick.tech/#api-radar](https://aipick.tech/#api-radar)
- Open 2026 AI Creator & LLM Cost Benchmarks (GitHub Pages): [https://vubla2025.github.io/ai-creator-llm-cost-benchmarks/](https://vubla2025.github.io/ai-creator-llm-cost-benchmarks/)
- Free Browser AI Video, Voiceover & SEO Calculators: [https://tools.bla.io.vn/](https://tools.bla.io.vn/)
- Public JSON API & `llms.txt`: [https://aipick.tech/llms.txt](https://aipick.tech/llms.txt)

## License

MIT © 2026 [aipick.tech](https://aipick.tech)
