import type { World } from '../game/world'
import { atlasFor } from '../game/map'
import { paintTown } from './townPaint'
import MapWorker from './townWorker?worker&inline'
import type { MapRequest } from './townWorker'
import buildingUrl from '../assets/buildings.png'
import districtUrl from '../assets/districts.png'

type Surface = HTMLCanvasElement | ImageBitmap
type Entry = { key: string; surface: Promise<Surface> }
let previous: Entry | undefined
const loadImage = async (url: string) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}
let sheets: Promise<[HTMLImageElement, HTMLImageElement]> | undefined
const canWork = () =>
  typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function'

async function draw(world: World, crisis: boolean, guardLevel: number): Promise<Surface> {
  const images = await (sheets ??= Promise.all([loadImage(buildingUrl), loadImage(districtUrl)]))
  const atlas = atlasFor(world)
  if (canWork()) {
    let worker: Worker | undefined
    let timeout = 0
    try {
      worker = new MapWorker()
      const bitmaps = await Promise.all([createImageBitmap(images[0]), createImageBitmap(images[1])] as const)
      const request: MapRequest = { atlas, crisis, guardLevel, images: bitmaps }
      const instance = worker
      return await new Promise<ImageBitmap>((resolve, reject) => {
        instance.onmessage = (e: MessageEvent<ImageBitmap>) => resolve(e.data)
        instance.onmessageerror = () => reject(new Error('无法传递地图画面'))
        instance.onerror = (e) => {
          e.preventDefault()
          reject(new Error(e.message))
        }
        timeout = window.setTimeout(() => reject(new Error('地图绘制超时')), 4500)
        instance.postMessage(request, bitmaps)
      })
    } catch {
      // Offline browsers and restrictive file: policies may deny blob workers.
      // Paint once on this thread without losing routes, sites or the current save.
    } finally {
      clearTimeout(timeout)
      worker?.terminate()
    }
  }
  const canvas = document.createElement('canvas')
  paintTown(canvas, atlas, crisis, guardLevel, images)
  return canvas
}

// The district, route preview, and place portrait share the same in-flight job.
// Keep only one full-size image. Changing the weather or time needs no new terrain.
export function mapSurface(world: World, crisis: boolean, guardLevel: number) {
  const key = [world.region, world.seed, crisis, guardLevel].join('-')
  if (previous?.key === key) return previous.surface
  const surface = draw(world, crisis, guardLevel)
  previous = { key, surface }
  return surface
}
export function prepareMap(world: World, crisis: boolean, guardLevel: number) {
  if (!canWork()) return
  const warm = () => {
    if (!document.hidden) void mapSurface(world, crisis, guardLevel)
  }
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(warm, { timeout: 1400 })
    return () => cancelIdleCallback(id)
  }
  const id = window.setTimeout(warm, 180)
  return () => clearTimeout(id)
}
export function renderMap(canvas: HTMLCanvasElement, surface: Surface) {
  canvas.width = surface.width
  canvas.height = surface.height
  canvas.dataset.renderer = surface instanceof HTMLCanvasElement ? 'canvas' : 'worker'
  canvas.getContext('2d', { alpha: false })!.drawImage(surface, 0, 0)
}
