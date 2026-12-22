import type { tone } from '../audio'

// One short sound on arrival, plus an ambient cue until the player responds.
// A future story without its own cue still receives a neutral signal.
type Feedback = { effect: string; sound: NonNullable<Parameters<typeof tone>[0]> }
export const feedback: Record<string, Feedback> = {
  neighbor: { effect: 'knock', sound: 'knock' },
  alarm: { effect: 'alarm', sound: 'siren' },
  pipeline: { effect: 'leak', sound: 'drip' },
  shadow: { effect: 'shadow', sound: 'step' },
  delivery: { effect: 'knock', sound: 'knock' },
  transmission: { effect: 'signal', sound: 'radio' },
  blackout: { effect: 'blackout', sound: 'bad' },
  vendor: { effect: 'knock', sound: 'knock' },
  stray: { effect: 'stray', sound: 'cat' },
  wind: { effect: 'wind', sound: 'rustle' },
  memory: { effect: 'signal', sound: 'event' },
  breach: { effect: 'knock', sound: 'block' },
  footsteps: { effect: 'knock', sound: 'knock' },
  stair: { effect: 'shadow', sound: 'step' },
  pests: { effect: 'pests', sound: 'rustle' },
  truck: { effect: 'shadow', sound: 'block' },
  rooftop: { effect: 'flag', sound: 'rustle' },
  flood: { effect: 'flood', sound: 'drip' },
  almanac: { effect: 'page', sound: 'rustle' },
  lateBeacon: { effect: 'signal', sound: 'radio' },
}
export function cue(id: string): Feedback {
  return feedback[id] ?? { effect: 'signal', sound: 'event' }
}
