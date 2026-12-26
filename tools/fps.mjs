// Frame rate while the camera circles a city: node tools/fps.mjs [city] [seconds]; QUERY=graphics=high adds to the address
import { chromium } from 'playwright-core'

const [city = 'ashhill', seconds = '5'] = process.argv.slice(2), base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await page.goto(`${base}?city=${city}&${process.env.QUERY ?? ''}`)
await page.waitForFunction('window.built', null, { timeout: 40000 })
await page.waitForTimeout(1000)
const run = (title, k) => page.evaluate(async ([title, k, seconds]) => {
  const s = window.scene, target = s.controls.target.clone(), from = s.camera.position.clone().sub(target).multiplyScalar(k), times = []
  const gl = s.renderer.getContext(), pixel = new Uint8Array(4)
  let last = performance.now()
  const start = last
  while (last - start < seconds * 1000) {
    const a = ((last - start) / 1000) * 0.5, p = from.clone().applyAxisAngle(s.camera.up, a).add(target)
    s.lookFrom(p, target, false)
    await new Promise(requestAnimationFrame)
    // Reading a pixel waits for the GPU, so the time covers the whole frame.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    const now = performance.now()
    times.push(now - last)
    last = now
  }
  times.sort((a, b) => a - b)
  const e = gl.getExtension('WEBGL_debug_renderer_info'), at = q => times[Math.floor(times.length * q)]
  return `${title}: ${(1000 / at(0.5)).toFixed(0)} fps median, ${(1000 / at(0.95)).toFixed(0)} fps worst 5%, ${(s.renderer.info.render.triangles / 1e6).toFixed(2)}M triangles, ${s.renderer.info.render.calls} calls, ${gl.getParameter(e.UNMASKED_RENDERER_WEBGL).slice(0, 60)}`
}, [title, k, Number(seconds)])
console.log(await run('whole city', 1))
console.log(await run('close up', 0.22))
await browser.close()
