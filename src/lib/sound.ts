// Thunder-themed sound design, synthesised live with the Web Audio API.
// No audio files ship with the app: every sound is shaped noise + oscillators.

let ctx: AudioContext | null = null
let master: GainNode
let wet: ConvolverNode
let enabled = true
let bed: { nodes: (OscillatorNode | AudioBufferSourceNode)[]; gain: GainNode; timers: number[] } | null = null

function noiseBuffer(ac: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 } else d[i] = w
  }
  return buf
}

// A long, dark impulse response = "open sky" reverb for the thunder tail.
function impulse(ac: AudioContext, seconds: number): AudioBuffer {
  const buf = ac.createBuffer(2, Math.floor(ac.sampleRate * seconds), ac.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let last = 0
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length
      last = (last + 0.25 * (Math.random() * 2 - 1)) / 1.25
      d[i] = last * Math.pow(1 - t, 2.6) * 2.2
    }
  }
  return buf
}

function audio(): AudioContext | null {
  if (!enabled) return null
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = 0.55
      master.connect(ctx.destination)
      wet = ctx.createConvolver()
      wet.buffer = impulse(ctx, 3.4)
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.55
      wet.connect(wetGain).connect(master)
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

function burst(ac: AudioContext, opts: {
  at: number; dur: number; brown?: boolean; type: BiquadFilterType; from: number; to?: number; q?: number; peak: number; attack?: number; reverb?: number
}) {
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(ac, opts.dur + 0.1, !!opts.brown)
  const f = ac.createBiquadFilter()
  f.type = opts.type
  f.Q.value = opts.q ?? 0.7
  f.frequency.setValueAtTime(opts.from, opts.at)
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, opts.at + opts.dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, opts.at)
  g.gain.exponentialRampToValueAtTime(opts.peak, opts.at + (opts.attack ?? 0.008))
  g.gain.exponentialRampToValueAtTime(0.0001, opts.at + opts.dur)
  src.connect(f).connect(g)
  g.connect(master)
  if (opts.reverb) {
    const send = ac.createGain()
    send.gain.value = opts.reverb
    g.connect(send).connect(wet)
  }
  src.start(opts.at)
  src.stop(opts.at + opts.dur + 0.1)
}

function tone(ac: AudioContext, at: number, type: OscillatorType, from: number, to: number, dur: number, peak: number, reverb = 0) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(peak, at + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g)
  g.connect(master)
  if (reverb) {
    const send = ac.createGain()
    send.gain.value = reverb
    g.connect(send).connect(wet)
  }
  o.start(at)
  o.stop(at + dur + 0.05)
}

export const sfx = {
  setEnabled(on: boolean) {
    enabled = on
    if (!on) sfx.stopBed()
  },

  /** Tiny static tick for button presses. */
  tap() {
    const ac = audio(); if (!ac) return
    const t = ac.currentTime
    tone(ac, t, 'sine', 1500, 700, 0.05, 0.05)
    burst(ac, { at: t, dur: 0.03, type: 'highpass', from: 5000, peak: 0.03 })
  },

  /** Electric arc: crackling sparks over a falling whine. Plays when work starts. */
  zap() {
    const ac = audio(); if (!ac) return
    const t = ac.currentTime
    for (let i = 0; i < 6; i++) {
      burst(ac, { at: t + i * 0.028 + Math.random() * 0.012, dur: 0.035, type: 'bandpass', from: 3200 + Math.random() * 3000, q: 4, peak: 0.16, reverb: 0.25 })
    }
    tone(ac, t, 'sawtooth', 2600, 180, 0.28, 0.035, 0.3)
  },

  /** Bright two-note spark: the scan found something. */
  chime() {
    const ac = audio(); if (!ac) return
    const t = ac.currentTime
    tone(ac, t, 'sine', 988, 988, 0.5, 0.07, 0.5)
    tone(ac, t + 0.09, 'sine', 1480, 1480, 0.7, 0.06, 0.6)
    burst(ac, { at: t, dur: 0.05, type: 'highpass', from: 6000, peak: 0.04, reverb: 0.4 })
  },

  /** Lightning strike: sharp crack, then a long rolling rumble. Plays on completion. */
  thunder() {
    const ac = audio(); if (!ac) return
    const t = ac.currentTime + 0.02
    burst(ac, { at: t, dur: 0.22, type: 'highpass', from: 1400, peak: 0.5, attack: 0.003, reverb: 0.7 })
    burst(ac, { at: t + 0.07, dur: 0.3, type: 'bandpass', from: 900, to: 300, q: 0.8, peak: 0.4, reverb: 0.7 })
    burst(ac, { at: t + 0.05, dur: 4.6, brown: true, type: 'lowpass', from: 520, to: 55, peak: 0.95, attack: 0.05, reverb: 0.5 })
    burst(ac, { at: t + 0.9, dur: 3.2, brown: true, type: 'lowpass', from: 240, to: 50, peak: 0.45, attack: 0.5, reverb: 0.5 })
  },

  /**
   * The working soundtrack: a warm, slowly opening pad (Dadd9), bright
   * pentatonic plucks that sparkle like static charge, and a thunder roll
   * far in the distance every so often. Loops until stopBed().
   */
  startBed() {
    const ac = audio(); if (!ac || bed) return
    const t = ac.currentTime
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(1, t + 2.2)
    gain.connect(master)
    const send = ac.createGain()
    send.gain.value = 0.9
    gain.connect(send).connect(wet)

    // pad: detuned pairs through a breathing low-pass
    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 950
    lp.Q.value = 0.6
    lp.connect(gain)
    const sweep = ac.createOscillator()
    sweep.frequency.value = 0.07
    const sweepDepth = ac.createGain()
    sweepDepth.gain.value = 420
    sweep.connect(sweepDepth).connect(lp.frequency)
    const nodes: (OscillatorNode | AudioBufferSourceNode)[] = [sweep]
    const voice = (freq: number, type: OscillatorType, level: number, detune: number) => {
      const o = ac.createOscillator()
      o.type = type
      o.frequency.value = freq
      o.detune.value = detune
      const g = ac.createGain()
      g.gain.value = level
      o.connect(g).connect(lp)
      nodes.push(o)
    }
    for (const f of [146.83, 220.0, 329.63, 369.99]) {
      voice(f, 'triangle', 0.05, -5)
      voice(f, 'sine', 0.045, 6)
    }
    voice(73.42, 'sine', 0.07, 0)
    nodes.forEach((n) => n.start(t))

    // sparkle: quiet plucks from D major pentatonic, never the same twice in a row
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51]
    let last = -1
    const pluck = window.setInterval(() => {
      if (!ctx || Math.random() < 0.3) return
      let i = Math.floor(Math.random() * scale.length)
      if (i === last) i = (i + 2) % scale.length
      last = i
      const now = ctx.currentTime
      tone(ctx, now, 'sine', scale[i], scale[i], 0.9, 0.035, 0.9)
      tone(ctx, now, 'triangle', scale[i] * 2, scale[i] * 2, 0.25, 0.008, 0.6)
    }, 430)

    // far-off thunder
    const roll = () => {
      if (!ctx) return
      burst(ctx, { at: ctx.currentTime, dur: 3.4, brown: true, type: 'lowpass', from: 230, to: 60, peak: 0.16, attack: 0.5, reverb: 0.8 })
    }
    const thunder = window.setInterval(roll, 8500)
    const first = window.setTimeout(roll, 2600)

    bed = { nodes, gain, timers: [pluck, thunder, first] }
  },

  stopBed() {
    if (!bed || !ctx) return
    const { nodes, gain, timers } = bed
    bed = null
    timers.forEach((id) => { window.clearInterval(id); window.clearTimeout(id) })
    const t = ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
    nodes.forEach((n) => n.stop(t + 1.5))
  },
}
