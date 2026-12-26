import * as THREE from 'three'
import { defaultOptions, PRESETS } from '../core/options.ts'
import { nameFromFile } from '../core/parse.ts'
import { Engine } from './engine.ts'
import { CityScene } from './scene.ts'

const q = new URLSearchParams(location.search)
const scene = new CityScene(document.querySelector<HTMLCanvasElement>('#view')!)
const options = structuredClone(PRESETS.find(p => p.id === q.get('preset'))?.options ?? defaultOptions())
const engine = new Engine(scene, options)
if (q.has('hour')) scene.setHour(Number(q.get('hour')))
engine.onError = m => console.error(m)
engine.onBuilt = ms => {
  // View in map metres: eye x,y,z then target x,y,z.
  const v = q.get('view')?.split(',').map(Number)
  if (v?.length === 6) scene.lookFrom(new THREE.Vector3(v[0], v[2], -v[1]!), new THREE.Vector3(v[3], v[5], -v[4]!), false)
  Object.assign(window, { built: ms })
}
Object.assign(window, { scene, engine, options })
const file = `${q.get('city') ?? 'lowfair'}.json`
engine.load(nameFromFile(file), await (await fetch(`/samples/${file}`)).text()).catch(e => console.error(e.message))
