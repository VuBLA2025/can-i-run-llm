import { execFileSync } from 'node:child_process';
import os from 'node:os';
const KNOWN_GPU_BANDWIDTH = [
    { match: /rtx\s*5090/i, bw: 1792, slug: 'rtx-5090-32gb' },
    { match: /rtx\s*5080/i, bw: 960, slug: 'rtx-5080-16gb' },
    { match: /rtx\s*5070\s*ti/i, bw: 896 },
    { match: /rtx\s*4090/i, bw: 1008, slug: 'rtx-4090-24gb' },
    { match: /rtx\s*4080/i, bw: 736 },
    { match: /rtx\s*4070\s*ti\s*super/i, bw: 672, slug: 'rtx-4070-ti-super-16gb' },
    { match: /rtx\s*4070/i, bw: 504 },
    { match: /rtx\s*4060\s*ti/i, bw: 288, slug: 'rtx-4060-ti-16gb' },
    { match: /rtx\s*4060/i, bw: 272 },
    { match: /rtx\s*3090/i, bw: 936, slug: 'rtx-3090-24gb' },
    { match: /rtx\s*3080/i, bw: 760 },
    { match: /rtx\s*3070/i, bw: 448 },
    { match: /rtx\s*3060/i, bw: 360, slug: 'rtx-3060-12gb' },
    { match: /h100/i, bw: 3350, slug: 'cloud-h100-80gb' },
    { match: /a100/i, bw: 2039, slug: 'cloud-a100-80gb' },
    { match: /l40s/i, bw: 864, slug: 'cloud-l40s-48gb' },
    { match: /a40/i, bw: 696, slug: 'cloud-a40-48gb' },
    { match: /7900\s*xtx/i, bw: 960, slug: 'rx-7900-xtx-24gb' },
];
const MANUAL_PRESETS = {
    'rtx-3060': { name: 'NVIDIA RTX 3060 12GB', slug: 'rtx-3060-12gb', totalMemoryGb: 12, usableVramGb: 11.4, bandwidthGbS: 360, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'rtx-4060-ti': { name: 'NVIDIA RTX 4060 Ti 16GB', slug: 'rtx-4060-ti-16gb', totalMemoryGb: 16, usableVramGb: 15.3, bandwidthGbS: 288, efficiency: 0.7, source: 'manual', gpuCount: 1 },
    'rtx-4070-ti-super': { name: 'NVIDIA RTX 4070 Ti Super 16GB', slug: 'rtx-4070-ti-super-16gb', totalMemoryGb: 16, usableVramGb: 15.3, bandwidthGbS: 672, efficiency: 0.72, source: 'manual', gpuCount: 1 },
    'rtx-3090': { name: 'NVIDIA RTX 3090 24GB', slug: 'rtx-3090-24gb', totalMemoryGb: 24, usableVramGb: 23.2, bandwidthGbS: 936, efficiency: 0.7, source: 'manual', gpuCount: 1 },
    'rtx-4090': { name: 'NVIDIA RTX 4090 24GB', slug: 'rtx-4090-24gb', totalMemoryGb: 24, usableVramGb: 23.3, bandwidthGbS: 1008, efficiency: 0.72, source: 'manual', gpuCount: 1 },
    'rtx-5090': { name: 'NVIDIA RTX 5090 32GB', slug: 'rtx-5090-32gb', totalMemoryGb: 32, usableVramGb: 31.2, bandwidthGbS: 1792, efficiency: 0.72, source: 'manual', gpuCount: 1 },
    '2x-3090': { name: '2x NVIDIA RTX 3090 (48GB)', slug: 'dual-rtx-3090-48gb', totalMemoryGb: 48, usableVramGb: 46.2, bandwidthGbS: 936, efficiency: 0.64, source: 'manual', gpuCount: 2 },
    'm4-16': { name: 'Mac Mini M4 16GB Unified', slug: 'mac-mini-m4-16gb', totalMemoryGb: 16, usableVramGb: 12, bandwidthGbS: 120, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'm4-pro-48': { name: 'Mac Mini M4 Pro 48GB Unified', slug: 'mac-mini-m4-pro-48gb', totalMemoryGb: 48, usableVramGb: 36, bandwidthGbS: 273, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'm4-max-64': { name: 'MacBook Pro M4 Max 64GB', slug: 'macbook-pro-m4-max-64gb', totalMemoryGb: 64, usableVramGb: 48, bandwidthGbS: 546, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'm4-max-128': { name: 'MacBook Pro M4 Max 128GB', slug: 'macbook-pro-m4-max-128gb', totalMemoryGb: 128, usableVramGb: 96, bandwidthGbS: 546, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'm3-ultra-192': { name: 'Mac Studio M3 Ultra 192GB', slug: 'mac-studio-m3-ultra-192gb', totalMemoryGb: 192, usableVramGb: 150, bandwidthGbS: 819, efficiency: 0.68, source: 'manual', gpuCount: 1 },
    'a40': { name: 'Cloud NVIDIA A40 48GB', slug: 'cloud-a40-48gb', totalMemoryGb: 48, usableVramGb: 47, bandwidthGbS: 696, efficiency: 0.72, source: 'manual', gpuCount: 1 },
    'a100': { name: 'Cloud NVIDIA A100 80GB', slug: 'cloud-a100-80gb', totalMemoryGb: 80, usableVramGb: 78.5, bandwidthGbS: 2039, efficiency: 0.74, source: 'manual', gpuCount: 1 },
    'h100': { name: 'Cloud NVIDIA H100 80GB', slug: 'cloud-h100-80gb', totalMemoryGb: 80, usableVramGb: 78.5, bandwidthGbS: 3350, efficiency: 0.75, source: 'manual', gpuCount: 1 },
};
export function parseNvidiaSmiOutput(raw) {
    const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    if (lines.length === 0)
        return null;
    let totalMb = 0;
    let firstName = '';
    let gpuCount = 0;
    for (const line of lines) {
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length < 2)
            continue;
        const mb = Number.parseFloat(parts[1]);
        if (!Number.isFinite(mb) || mb <= 0)
            continue;
        if (!firstName)
            firstName = parts[0];
        totalMb += mb;
        gpuCount++;
    }
    if (!gpuCount || totalMb <= 0)
        return null;
    const totalGb = Math.round((totalMb / 1024) * 10) / 10;
    const usableVramGb = Math.round(totalGb * 0.96 * 10) / 10;
    const matched = KNOWN_GPU_BANDWIDTH.find((g) => g.match.test(firstName));
    const bw = matched?.bw ?? (totalGb >= 24 ? 900 : totalGb >= 16 ? 450 : 320);
    const displayName = gpuCount > 1 ? `${gpuCount}x ${firstName} (${totalGb}GB)` : `${firstName} (${totalGb}GB)`;
    const slug = gpuCount === 2 && /3090/i.test(firstName)
        ? 'dual-rtx-3090-48gb'
        : gpuCount === 2 && /4090/i.test(firstName)
            ? 'dual-rtx-4090-48gb'
            : matched?.slug ?? 'rtx-4090-24gb';
    return {
        name: displayName,
        slug,
        totalMemoryGb: totalGb,
        usableVramGb,
        bandwidthGbS: bw,
        efficiency: gpuCount > 1 ? 0.65 : 0.71,
        source: 'nvidia-smi',
        gpuCount,
    };
}
export function parseAppleSilicon(brand, memBytes) {
    if (!/apple\s+m[1-9]/i.test(brand) || memBytes <= 0)
        return null;
    const totalGb = Math.round(memBytes / (1024 ** 3));
    const usableVramGb = Math.round(totalGb * 0.75 * 10) / 10;
    let bw = 120;
    if (/ultra/i.test(brand))
        bw = 819;
    else if (/max/i.test(brand))
        bw = /m4/i.test(brand) ? 546 : 400;
    else if (/pro/i.test(brand))
        bw = /m4/i.test(brand) ? 273 : 200;
    let slug = 'mac-mini-m4-16gb';
    if (totalGb >= 384)
        slug = 'mac-studio-m3-ultra-512gb';
    else if (totalGb >= 160)
        slug = 'mac-studio-m3-ultra-192gb';
    else if (totalGb >= 96)
        slug = 'macbook-pro-m4-max-128gb';
    else if (totalGb >= 60)
        slug = 'macbook-pro-m4-max-64gb';
    else if (totalGb >= 36)
        slug = 'mac-mini-m4-pro-48gb';
    return {
        name: `${brand.trim()} (${totalGb}GB Unified)`,
        slug,
        totalMemoryGb: totalGb,
        usableVramGb,
        bandwidthGbS: bw,
        efficiency: 0.68,
        source: 'apple-silicon',
        gpuCount: 1,
    };
}
export function resolveManualGpu(flagVal) {
    const key = flagVal.trim().toLowerCase();
    if (MANUAL_PRESETS[key])
        return MANUAL_PRESETS[key];
    const fuzzy = Object.entries(MANUAL_PRESETS).find(([k, v]) => k.includes(key) || v.slug.includes(key));
    if (fuzzy)
        return fuzzy[1];
    const gb = Number.parseFloat(key.replace(/gb$/i, ''));
    if (Number.isFinite(gb) && gb >= 4 && gb <= 1024) {
        return {
            name: `Custom ${gb}GB GPU`,
            slug: gb >= 48 ? 'cloud-a40-48gb' : gb >= 24 ? 'rtx-4090-24gb' : 'rtx-4070-ti-super-16gb',
            totalMemoryGb: gb,
            usableVramGb: Math.round(gb * 0.95 * 10) / 10,
            bandwidthGbS: gb >= 80 ? 2000 : gb >= 24 ? 950 : 450,
            efficiency: 0.7,
            source: 'manual',
            gpuCount: 1,
        };
    }
    return MANUAL_PRESETS['rtx-4090'];
}
function tryExec(cmd, args) {
    try {
        return execFileSync(cmd, args, { encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] });
    }
    catch {
        return null;
    }
}
export function detectLocalHardware(manualGpu) {
    if (manualGpu)
        return resolveManualGpu(manualGpu);
    // 1. NVIDIA CUDA GPUs (Windows / Linux)
    const smi = tryExec('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']);
    if (smi) {
        const parsed = parseNvidiaSmiOutput(smi);
        if (parsed)
            return parsed;
    }
    // 2. macOS Apple Silicon Unified Memory
    if (process.platform === 'darwin') {
        const brand = tryExec('sysctl', ['-n', 'machdep.cpu.brand_string']) || '';
        const memRaw = tryExec('sysctl', ['-n', 'hw.memsize']) || String(os.totalmem());
        const parsed = parseAppleSilicon(brand, Number(memRaw.trim()));
        if (parsed)
            return parsed;
    }
    // 3. Windows non-NVIDIA GPU fallback (WMI)
    if (process.platform === 'win32') {
        const wmi = tryExec('powershell.exe', [
            '-NoProfile',
            '-Command',
            'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress',
        ]);
        if (wmi) {
            try {
                const raw = JSON.parse(wmi);
                const list = Array.isArray(raw) ? raw : [raw];
                const discrete = list
                    .filter((g) => g?.Name && !/microsoft basic|parsec|virtual/i.test(g.Name))
                    .sort((a, b) => (Number(b.AdapterRAM) || 0) - (Number(a.AdapterRAM) || 0))[0];
                if (discrete && Number(discrete.AdapterRAM) >= 2 * 1024 ** 3) {
                    const gb = Math.round((Number(discrete.AdapterRAM) / 1024 ** 3) * 10) / 10;
                    const matched = KNOWN_GPU_BANDWIDTH.find((x) => x.match.test(discrete.Name));
                    return {
                        name: `${discrete.Name} (${gb}GB)`,
                        slug: matched?.slug ?? 'rtx-3060-12gb',
                        totalMemoryGb: gb,
                        usableVramGb: Math.round(gb * 0.92 * 10) / 10,
                        bandwidthGbS: matched?.bw ?? 320,
                        efficiency: 0.65,
                        source: 'windows-wmi',
                        gpuCount: 1,
                    };
                }
            }
            catch {
                // fallback to CPU RAM
            }
        }
    }
    // 4. System RAM CPU-inference fallback
    const sysRamGb = Math.max(4, Math.round((os.totalmem() / 1024 ** 3) * 10) / 10);
    const usable = Math.round(sysRamGb * 0.72 * 10) / 10;
    return {
        name: `CPU + System RAM (${sysRamGb}GB DDR)`,
        slug: 'vps-kvm4-16gb-cpu',
        totalMemoryGb: sysRamGb,
        usableVramGb: usable,
        bandwidthGbS: 50,
        efficiency: 0.55,
        source: 'cpu-ram',
        gpuCount: 0,
    };
}
