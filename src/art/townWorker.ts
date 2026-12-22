import type { Atlas } from '../game/map'
import { paintTown } from './townPaint'

export type MapRequest = { atlas: Atlas; crisis: boolean; guardLevel: number; images: [ImageBitmap, ImageBitmap] }

self.onmessage = ({ data }: MessageEvent<MapRequest>) => {
  const { atlas, crisis, guardLevel, images } = data
  const buffer = new OffscreenCanvas(1, 1)
  paintTown(buffer, atlas, crisis, guardLevel, images)
  const bitmap = buffer.transferToImageBitmap()
  postMessage(bitmap, { transfer: [bitmap] })
}
