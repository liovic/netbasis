// packages/core/src/buffer.ts

import { WINDOW_SIZE } from './constants';

export type EndpointBuffer = {
    readonly id: string;
    readonly buffer: Uint8Array;
    head: number;
    density: number;
    activeThisEpoch: boolean;
};

export const createEndpointBuffer = (id: string): EndpointBuffer => ({
    id,
    buffer: new Uint8Array(WINDOW_SIZE),
    head: 0,
    density: 0,
    activeThisEpoch: false,
});

export const markActive = (ep: EndpointBuffer): void => {
    ep.activeThisEpoch = true;
};

export const tick = (ep: EndpointBuffer): void => {
    const oldValue = ep.buffer[ep.head];
    const newValue = ep.activeThisEpoch ? 1 : 0;

    ep.density = ep.density - oldValue + newValue;

    ep.buffer[ep.head] = newValue;
    ep.head = (ep.head + 1) % WINDOW_SIZE;

    ep.activeThisEpoch = false;
};

export const getEntropy = (ep: EndpointBuffer): number => {
    const p = ep.density / WINDOW_SIZE;
    if (p === 0 || p === 1) return 0;
    const q = 1 - p;
    return -(p * Math.log2(p) + q * Math.log2(q));
};
