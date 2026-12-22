/**
 * Zero-dependency Web Audio synthesizer for crisp tactile dice clack & settle sounds.
 */

let sharedCtx = null;

function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playClack(intensity = 0.7, pitchJitter = 1.0) {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gainScale = Math.max(0.08, Math.min(1, intensity)) * 0.22;

  // Short crisp resonant body tap
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  const baseFreq = (420 + Math.random() * 140) * pitchJitter;
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.045);

  oscGain.gain.setValueAtTime(gainScale * 0.85, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);

  // Subtle filtered noise snap for acrylic/resin tabletop texture
  const bufSize = Math.floor(ctx.sampleRate * 0.032);
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.5);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1600 * pitchJitter, now);
  filter.Q.setValueAtTime(2.6, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(gainScale * 1.15, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
}

export function playRollSequence(durationMs = 1100) {
  // Schedule realistic diminishing tabletop bounces across the tumble
  const times = [0.02, 0.24, 0.45, 0.64, 0.80, 0.94];
  times.forEach((frac, i) => {
    const delay = Math.round(durationMs * frac);
    const intensity = i === times.length - 1 ? 0.55 : Math.max(0.18, 0.95 - i * 0.14);
    const pitch = i === times.length - 1 ? 0.82 : 0.92 + Math.random() * 0.24;
    setTimeout(() => playClack(intensity, pitch), delay);
  });
}
