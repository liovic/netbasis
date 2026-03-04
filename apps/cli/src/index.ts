// apps/cli/src/index.ts

import { spawn } from 'node:child_process';
import * as readline from 'node:readline';
import os from 'node:os';
import {
    createEndpointBuffer,
    markActive,
    tick,
    getEntropy,
    calculateSimilarityCircular,
    SIMILARITY_THRESHOLD,
    MAX_PHASE_SHIFT
} from '@netbasis/core';

import type { EndpointBuffer } from '@netbasis/core';

const interfaces = os.networkInterfaces();
const LOCAL_IP = Object.values(interfaces)
    .flat()
    .find(i => i?.family === 'IPv4' && !i.internal)?.address;

if (!LOCAL_IP) {
    console.warn("Could not detect local IPv4 address. Defaulting to localhost.");
}

const IP_TO_USE = LOCAL_IP || '127.0.0.1';

console.log(`Detected local IP: ${IP_TO_USE}`);

const MIN_DENSITY = 5;
const ENTROPY_THRESHOLD = 0.4;
const ALERT_COOLDOWN_MS = 30000;

const networkState = new Map<string, EndpointBuffer>();
const lastAlerted = new Map<string, number>();

function getOrCreateEndpoint(ip: string): EndpointBuffer {
    if (!networkState.has(ip)) {
        networkState.set(ip, createEndpointBuffer(ip));
    }
    return networkState.get(ip)!;
}

setInterval(() => {
    networkState.forEach(endpoint => tick(endpoint));
}, 1000);

setInterval(() => {
    const all = Array.from(networkState.values());
    const active = all.filter(e => e.density >= MIN_DENSITY);

    if (active.length < 2) return;

    console.log(`\nNetBasis: Analysing ${active.length} busy endpoints...`);

    for (let i = 0; i < active.length; i++) {
        for (let j = i + 1; j < active.length; j++) {
            const epA = active[i];
            const epB = active[j];

            if (Math.abs(epA.density - epB.density) > 12) continue;

            const entropyA = getEntropy(epA);
            const entropyB = getEntropy(epB);

            let threshold = SIMILARITY_THRESHOLD;
            if (entropyA < ENTROPY_THRESHOLD || entropyB < ENTROPY_THRESHOLD) {
                threshold = Math.max(0.93, SIMILARITY_THRESHOLD + 0.08);
            }

            let maxScore = 0;
            let bestType = '';
            let bestDirection = '';
            let bestLag = 0;

            for (let lag = -MAX_PHASE_SHIFT; lag <= MAX_PHASE_SHIFT; lag++) {
                const score = calculateSimilarityCircular(epA.buffer, epA.head, epB.buffer, epB.head, lag);

                if (score > maxScore) {
                    maxScore = score;
                    bestLag = lag;

                    if (lag === 0) {
                        bestType = 'COORDINATED BEHAVIOUR (Sync)';
                        bestDirection = `${epA.id} ⟷ ${epB.id}`;
                    } else {
                        bestType = 'LATERAL MOVEMENT';
                        bestDirection = lag < 0
                            ? `${epA.id} ➔ ${epB.id} (${-lag}s delay)`
                            : `${epB.id} ➔ ${epA.id} (${lag}s delay)`;
                    }
                }
            }

            if (maxScore > threshold) {
                const pairKey = [epA.id, epB.id].sort().join('-');
                const now = Date.now();

                if (lastAlerted.has(pairKey) && now - lastAlerted.get(pairKey)! < ALERT_COOLDOWN_MS) {
                    continue;
                }

                lastAlerted.set(pairKey, now);

                console.log(`\nNETBASIS ALERT  ${new Date().toISOString()}`);
                console.log(`Type: ${bestType}`);
                console.log(`Nodes: ${bestDirection}`);
                console.log(`Confidence: ${(maxScore * 100).toFixed(1)}%`);
                console.log(`Densities: ${epA.id}:${epA.density} | ${epB.id}:${epB.density}`);
                console.log(`Entropy A/B: ${entropyA.toFixed(2)} / ${entropyB.toFixed(2)}`);
                console.log(`Lag: ${bestLag}s\n`);
            }
        }
    }
}, 5000);

console.log("NetBasis Engine starting...");

const tshark = spawn('tshark', [
    '-i', 'en0',
    '-l',
    '-T', 'ek',
    '-e', 'ip.src',
    '-e', 'ip.dst',
    '-Y', 'icmp or tcp.flags.syn==1'
]);

const rl = readline.createInterface({ input: tshark.stdout });

rl.on('line', (line) => {
    if (!line.trim() || !line.startsWith('{')) return;

    try {
        const packet = JSON.parse(line);
        const layers = packet.layers;
        if (!layers) return;

        const src = layers.ip_src?.[0];
        const dst = layers.ip_dst?.[0];

        if (src && dst) {
            if (src === IP_TO_USE && dst !== IP_TO_USE) {
                markActive(getOrCreateEndpoint(dst));
            }
            if (dst === IP_TO_USE && src !== IP_TO_USE) {
                markActive(getOrCreateEndpoint(src));
            }
        }
    } catch (e: any) {
    }
});

tshark.stderr.on('data', (data) => {
    const msg = data.toString();
    if (msg.includes('Capturing on')) {
        console.log(`${msg.trim()}`);
    }
});