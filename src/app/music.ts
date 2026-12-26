import { BAR, compose, type Note } from '../core/score.ts'

const pitchOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** Reverb, echo and a gentle limiter. Returns where the voices go in. */
function room(ctx: BaseAudioContext, out: AudioNode): { dry: AudioNode; wet: AudioNode } {
  const limit = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4, attack: 0.02, release: 0.4 }), dry = new GainNode(ctx, { gain: 0.8 }), wet = new GainNode(ctx, { gain: 0.5 })
  limit.connect(out)
  dry.connect(limit)
  // A hall made of fading noise, a little different in each ear.
  const seconds = 4.5, hall = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(ctx.sampleRate * seconds), sampleRate: ctx.sampleRate })
  for (let c = 0; c < 2; c++) {
    const d = hall.getChannelData(c)
    let low = 0
    for (let i = 0; i < d.length; i++) { const t = i / d.length; low += ((Math.random() * 2 - 1) - low) * (0.5 - 0.42 * t); d[i] = low * (1 - t) ** 3 * Math.min(1, i / 900) }
  }
  const reverb = new ConvolverNode(ctx, { buffer: hall }), echo = new DelayNode(ctx, { delayTime: (BAR / 8) * 1.5, maxDelayTime: 2 }), again = new GainNode(ctx, { gain: 0.32 }), dull = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1600 })
  wet.connect(reverb).connect(limit)
  wet.connect(echo).connect(dull).connect(again).connect(echo)
  again.connect(reverb)
  return { dry, wet }
}

/** Plays one note on a voice made of a few plain waves. */
function sound(ctx: BaseAudioContext, to: { dry: AudioNode; wet: AudioNode }, n: Note, start: number): void {
  const t = start + n.at, f = pitchOf(n.pitch), gain = new GainNode(ctx, { gain: 0 }), g = gain.gain
  const wave = (type: OscillatorType, frequency: number, level: number, until: number, into: AudioNode, detune = 0): void => {
    const o = new OscillatorNode(ctx, { type, frequency, detune }), a = new GainNode(ctx, { gain: level })
    o.connect(a).connect(into)
    o.start(t); o.stop(until)
  }
  if (n.voice === 'pad') {
    const end = t + n.hold + 2.8, soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 520, Q: 0.4 })
    soft.frequency.setValueAtTime(420, t); soft.frequency.linearRampToValueAtTime(900, t + n.hold * 0.55); soft.frequency.linearRampToValueAtTime(420, end)
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(0.05 * n.force, t + 2.2); g.setValueAtTime(0.05 * n.force, t + n.hold); g.linearRampToValueAtTime(0, end)
    wave('triangle', f, 1, end, soft, -6); wave('triangle', f, 1, end, soft, 7); wave('sine', f / 2, 0.5, end, soft)
    soft.connect(gain)
  } else if (n.voice === 'bass') {
    const end = t + n.hold + 0.8
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(0.2 * n.force, t + 0.07); g.setTargetAtTime(0.09 * n.force, t + 0.1, 0.9); g.setTargetAtTime(0, t + n.hold, 0.2)
    // The octave above lets small speakers play the bass too.
    wave('sine', f, 1, end, gain); wave('sine', f * 2, 0.22, end, gain)
  } else {
    const bell = n.voice === 'bell', end = t + n.hold, peak = (bell ? 0.075 : 0.085) * n.force
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + (bell ? 0.004 : 0.015)); g.setTargetAtTime(0, t + 0.02, bell ? 0.55 : 0.85)
    // Fades out before the wave is cut off.
    g.setTargetAtTime(0, end - 0.25, 0.05)
    wave('sine', f, 1, end, gain)
    if (bell) { const tick = new GainNode(ctx, { gain: 0 }); tick.gain.setValueAtTime(0.3, t); tick.gain.setTargetAtTime(0, t, 0.09); wave('sine', f * 3.01, 1, t + 0.6, tick); tick.connect(gain) } else { wave('triangle', f, 0.3, end, gain, 4); wave('sine', f * 2, 0.14, end, gain) }
  }
  const pan = new StereoPannerNode(ctx, { pan: n.voice === 'bass' ? 0 : Math.sin(n.pitch * 1.7) * (n.voice === 'bell' ? 0.5 : 0.25) }), send = new GainNode(ctx, { gain: { pad: 0.5, keys: 0.45, bass: 0.05, bell: 0.9 }[n.voice] })
  gain.connect(pan)
  pan.connect(to.dry); pan.connect(send).connect(to.wet)
}

/** The first seconds of the piece as samples, for checking it without speakers. */
export async function render(seed: number, seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, 44100 * seconds, 44100), to = room(ctx, ctx.destination)
  for (let bar = 0; bar * BAR < seconds; bar++) for (const n of compose(seed, bar)) if (bar * BAR + n.at < seconds) sound(ctx, to, n, bar * BAR)
  return ctx.startRendering()
}

const LOUD = 1.7

/** Endless quiet music, written bar by bar while it plays. */
export class Music {
  private ctx: AudioContext | null = null
  private volume: GainNode | null = null
  private timer = 0

  get playing(): boolean { return this.timer !== 0 }

  start(): void {
    if (this.playing) return
    // Music is an extra: without a sound device the mode still works.
    try { this.ctx = new AudioContext() } catch { return }
    const { ctx } = this, volume = this.volume = new GainNode(ctx, { gain: 0 }), to = room(ctx, volume), seed = Math.floor(Math.random() * 1e6)
    volume.connect(ctx.destination)
    void ctx.resume().catch(() => {})
    volume.gain.setValueAtTime(0, ctx.currentTime); volume.gain.linearRampToValueAtTime(LOUD, ctx.currentTime + 2.5)
    let bar = 0, next = ctx.currentTime + 0.15
    // Written well ahead, because timers of a hidden page are slow.
    const write = () => {
      // After a sleep the piece goes on from now instead of catching up.
      if (next < ctx.currentTime) next = ctx.currentTime + 0.1
      for (; next < ctx.currentTime + BAR; next += BAR) for (const n of compose(seed, bar++)) sound(ctx, to, n, next)
    }
    write()
    this.timer = window.setInterval(write, 1000)
  }

  stop(): void {
    const { ctx, volume } = this
    clearInterval(this.timer)
    this.timer = 0
    this.ctx = this.volume = null
    if (!ctx || !volume) return
    volume.gain.cancelScheduledValues(ctx.currentTime)
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.3)
    window.setTimeout(() => { void ctx.close().catch(() => {}) }, 1600)
  }
}
