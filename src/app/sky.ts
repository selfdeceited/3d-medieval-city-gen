import * as THREE from 'three'

interface Key { at: number; sun: string; sunI: number; sky: string; ground: string; skyI: number; top: string; horizon: string; below: string }

/** Keyed by sun altitude (sine): deep night, dusk, golden hour, full day. */
const KEYS: Key[] = [
  { at: -0.3, sun: '#8fa8d8', sunI: 1.5, sky: '#7d94c0', ground: '#3a3f4c', skyI: 1.7, top: '#111b30', horizon: '#33466a', below: '#1a2334' },
  { at: -0.04, sun: '#a99cc8', sunI: 1.3, sky: '#8d9abb', ground: '#544a4c', skyI: 1.8, top: '#26365a', horizon: '#a87a72', below: '#4b4350' },
  { at: 0.16, sun: '#ffb270', sunI: 3.1, sky: '#b9c2d6', ground: '#6d5c4b', skyI: 1.8, top: '#5f86b4', horizon: '#f3c79a', below: '#b59a86' },
  { at: 0.5, sun: '#fff0d8', sunI: 3.6, sky: '#cfe0f2', ground: '#8a7d66', skyI: 2.1, top: '#6ea3d0', horizon: '#dfe6e4', below: '#c3c0b2' },
]

export interface Daylight {
  direction: THREE.Vector3; night: number
  sunColour: THREE.Color; sunIntensity: number
  skyColour: THREE.Color; groundColour: THREE.Color; skyIntensity: number
  top: THREE.Color; horizon: THREE.Color; below: THREE.Color
}

export function daylight(hour: number): Daylight {
  const a = ((hour - 6) / 12) * Math.PI, altitude = Math.sin(a) * 0.82
  let i = 0
  while (i < KEYS.length - 2 && altitude > KEYS[i + 1]!.at) i++
  const p = KEYS[i]!, q = KEYS[i + 1]!, t = Math.max(0, Math.min(1, (altitude - p.at) / (q.at - p.at)))
  const c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), t), n = (x: number, y: number) => x + (y - x) * t
  // At night the moon lights the city from a fixed side.
  const up = altitude > -0.04 ? Math.max(0.12, altitude) : 0.75
  const direction = altitude > -0.04 ? new THREE.Vector3(Math.cos(a), up, 0.45) : new THREE.Vector3(-0.5, up, 0.5)
  return {
    direction: direction.normalize(), night: Math.max(0, Math.min(1, (0.14 - altitude) / 0.2)),
    sunColour: c(p.sun, q.sun), sunIntensity: n(p.sunI, q.sunI),
    skyColour: c(p.sky, q.sky), groundColour: c(p.ground, q.ground), skyIntensity: n(p.skyI, q.skyI),
    top: c(p.top, q.top), horizon: c(p.horizon, q.horizon), below: c(p.below, q.below),
  }
}
