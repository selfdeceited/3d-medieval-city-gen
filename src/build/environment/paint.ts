import type { City } from '../../core/city.ts'
import type { StyleOptions } from '../../core/options.ts'

/**
 * Paints the ground seen from above. Called twice: a sharp map of the town and a coarse one of `city.extent`.
 * The canvas crops, so always paint the whole extent; skip details finer than a pixel.
 * The context is already scaled and flipped: draw in map metres with y pointing north.
 */
export function paintGround(ctx: OffscreenCanvasRenderingContext2D, city: City, options: StyleOptions, _metresPerPixel: number): void {
  const { minX, minY, maxX, maxY } = city.extent
  ctx.fillStyle = options.environment.grassColour
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY)
}
