import Essentia from './vendor/essentia-core.js';
import { EssentiaWASM } from './vendor/essentia-wasm.js';

const ready = typeof EssentiaWASM.EssentiaJS === 'function'
    ? Promise.resolve()
    : new Promise((resolve) => { EssentiaWASM.onRuntimeInitialized = resolve; });

const sampleRate = 44100;
const frameSize = 441;
const frameSeconds = frameSize / sampleRate;
const minimumNoteGap = 0.14;

// Track attacks in three frequency bands so that a light cymbal or snare
// can add a note even when the bass is already loud.
function measureAttacks(samples) {
    const attacks = new Float32Array(Math.ceil(samples.length / frameSize));
    const lowFollow = 1 - Math.exp(-2 * Math.PI * 200 / sampleRate);
    const midFollow = 1 - Math.exp(-2 * Math.PI * 2400 / sampleRate);
    let low = 0, mid = 0;
    let bassEnvelope = 0, midEnvelope = 0, highEnvelope = 0;

    for (let frame = 0; frame < attacks.length; frame++) {
        const start = frame * frameSize;
        const end = Math.min(start + frameSize, samples.length);
        let bassPower = 0, midPower = 0, highPower = 0;
        for (let i = start; i < end; i++) {
            const sample = samples[i];
            low += (sample - low) * lowFollow;
            mid += (sample - mid) * midFollow;
            bassPower += low ** 2;
            midPower += (mid - low) ** 2;
            highPower += (sample - mid) ** 2;
        }
        const count = end - start;
        const bass = Math.sqrt(bassPower / count);
        const middle = Math.sqrt(midPower / count);
        const high = Math.sqrt(highPower / count);
        attacks[frame] = Math.max(0, bass - bassEnvelope)
            + Math.max(0, middle - midEnvelope)
            + 2 * Math.max(0, high - highEnvelope);
        bassEnvelope += 0.35 * (bass - bassEnvelope);
        midEnvelope += 0.35 * (middle - midEnvelope);
        highEnvelope += 0.35 * (high - highEnvelope);
    }
    return attacks;
}

function peakNear(attacks, time, radius) {
    const start = Math.max(0, Math.ceil((time - radius) / frameSeconds));
    const end = Math.min(attacks.length - 1, Math.floor((time + radius) / frameSeconds));
    let strength = 0, peakTime = time;
    for (let i = start; i <= end; i++) {
        if (attacks[i] > strength) {
            strength = attacks[i];
            peakTime = (i + 0.5) * frameSeconds;
        }
    }
    return { time: peakTime, strength };
}

function findAccents(times, attacks) {
    const mainStrength = Array.from(times, (time) => peakNear(attacks, time, 0.09).strength);
    const accents = [];
    for (let i = 0; i < times.length - 1; i++) {
        const beat = times[i];
        const next = times[i + 1];
        const gap = next - beat;
        if (gap < minimumNoteGap * 2 || gap > 1.5) continue;

        const radius = Math.min(0.1, gap / 2 - minimumNoteGap);
        const peak = peakNear(attacks, beat + gap / 2, radius);
        if (peak.time - beat < minimumNoteGap || next - peak.time < minimumNoteGap) continue;

        const startFrame = Math.max(0, Math.floor(beat / frameSeconds));
        const endFrame = Math.min(attacks.length, Math.ceil(next / frameSeconds));
        let sum = 0;
        for (let frame = startFrame; frame < endFrame; frame++) sum += attacks[frame];
        const floor = Math.max(0.0001, 2.5 * sum / (endFrame - startFrame),
            0.24 * Math.max(mainStrength[i], mainStrength[i + 1]));
        if (peak.strength >= floor) accents.push([beat, peak.time]);
    }
    return accents;
}

self.onmessage = async ({ data: samples }) => {
    try {
        let power = 0;
        for (let i = 0; i < samples.length; i += 16) power += samples[i] ** 2;
        if (samples.length < sampleRate * 3 || power / (samples.length / 16) < 1e-8) {
            throw new Error('Không đủ tín hiệu để bắt nhịp.');
        }

        await ready;
        const engine = new Essentia(EssentiaWASM);
        const signal = engine.arrayToVector(samples);
        try {
            const result = engine.RhythmExtractor2013(signal, 208, 'multifeature', 40);
            const times = engine.vectorToArray(result.ticks);
            const accents = findAccents(times, measureAttacks(samples));
            self.postMessage({ bpm: result.bpm, confidence: result.confidence, times, accents }, [times.buffer]);
        } finally {
            signal.delete();
        }
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};
