let context: AudioContext | undefined
let enabled = true

export function enableSound(value: boolean) {
  enabled = value
}
export function tone(
  name:
    | 'click'
    | 'start'
    | 'event'
    | 'bad'
    | 'good'
    | 'dawn'
    | 'night'
    | 'step'
    | 'travel'
    | 'knock'
    | 'combat'
    | 'block'
    | 'siren'
    | 'rustle'
    | 'cat'
    | 'drip'
    | 'radio' = 'click'
) {
  if (!enabled || !window.AudioContext) return
  try {
    context ??= new AudioContext()
    const audio = context
    if (audio.state === 'suspended') void audio.resume()
    const melody = {
      step: [86, 72],
      travel: [180, 220, 260],
      knock: [93, 86, 93],
      combat: [110, 62, 45],
      block: [130, 96],
      drip: [800, 610],
      cat: [545, 699, 625, 480],
      rustle: [64, 92, 57],
      siren: [530, 720, 530, 720],
      radio: [370, 551, 350],
      click: [515],
      start: [329, 392, 494, 659],
      event: [392, 293, 392],
      bad: [180, 135],
      good: [440, 660],
      dawn: [247, 330, 392],
      night: [220, 165, 110],
    }[name]
    for (const [i, pitch] of melody.entries()) {
      const oscillator = audio.createOscillator()
      const envelope = audio.createGain()
      const t = audio.currentTime + i * (name === 'click' ? 0 : 0.085)
      const length = name === 'click' ? 0.044 : name === 'night' ? 0.49 : 0.21
      oscillator.type = name === 'click' || name === 'drip' ? 'sine' : 'triangle'
      if (['step', 'knock', 'combat', 'block', 'radio', 'rustle'].includes(name)) {
        const size = Math.ceil(audio.sampleRate * 0.12)
        const noise = audio.createBuffer(1, size, audio.sampleRate),
          data = noise.getChannelData(0)
        for (let n = 0; n < size; n++) data[n] = (Math.random() - 0.5) * (1 - n / size) ** 3
        const buffer = audio.createBufferSource(),
          filter = audio.createBiquadFilter()
        buffer.buffer = noise
        filter.type = 'lowpass'
        filter.frequency.value = name === 'combat' ? 3400 : name === 'radio' ? 2000 : name === 'rustle' ? 4600 : 620
        buffer.connect(filter)
        filter.connect(envelope)
        buffer.start(t)
      }
      oscillator.frequency.value = pitch
      if (name === 'cat' || name === 'siren')
        oscillator.frequency.exponentialRampToValueAtTime(melody[i + 1] ?? pitch * 0.84, t + 0.1)
      envelope.gain.setValueAtTime(0.0001, t)
      envelope.gain.exponentialRampToValueAtTime(name === 'click' ? 0.045 : 0.062, t + 0.008)
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + length)
      oscillator.connect(envelope)
      envelope.connect(audio.destination)
      oscillator.start(t)
      oscillator.stop(t + length + 0.02)
    }
  } catch {
    /* Sound is optional on browsers without an audio device. */
  }
}
