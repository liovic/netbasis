// packages/core/src/math.ts

export const calculateSimilarityCircular = (
    bufferA: Uint8Array,
    headA: number,
    bufferB: Uint8Array,
    headB: number,
    offset: number
): number => {
    const L = bufferA.length;
    let dot = 0, magA = 0, magB = 0;

    const baseOffset = ((headB - headA + offset) % L + L) % L;

    for (let i = 0; i < L; i++) {
        const valA = bufferA[i];

        let iB = i + baseOffset;
        if (iB >= L) {
            iB -= L;
        }

        const valB = bufferB[iB];

        dot += valA * valB;
        magA += valA * valA;
        magB += valB * valB;
    }

    if (magA === 0 || magB === 0) return 0;

    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
};