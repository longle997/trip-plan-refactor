export const MAX_IMAGE_PIXELS = 16_000_000
// The server turns a GIF or WebP into a still PNG, which is sure to fit its stored limit only up to this size.
const MAX_SERVER_CONVERTED_PIXELS = 1_000_000
const UNCHANGED_PIXEL_LIMITS: Partial<Record<string, number>> = {
  'image/png': MAX_IMAGE_PIXELS, 'image/jpeg': MAX_IMAGE_PIXELS,
  'image/gif': MAX_SERVER_CONVERTED_PIXELS, 'image/webp': MAX_SERVER_CONVERTED_PIXELS,
}

// Longest edge and JPEG quality, tried in order until the result fits.
const ATTEMPTS = [[2048, 0.85], [2048, 0.7], [1600, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6], [640, 0.5], [480, 0.5]] as const

export interface OpenedImage {
  width: number
  height: number
  toJpeg: (width: number, height: number, quality: number) => Promise<Blob>
  close: () => void
}

export class ImageSizeError extends Error {}

async function openImage(source: Blob): Promise<OpenedImage> {
  const bitmap = await createImageBitmap(source)
  return {
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
    toJpeg(width, height, quality) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) return Promise.reject(new Error('The image could not be drawn.'))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      context.drawImage(bitmap, 0, 0, width, height)
      return new Promise((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('The image could not be encoded.')), 'image/jpeg', quality))
    },
  }
}

/** Keep an image the server can accept as it is; otherwise redraw it as a smaller JPEG. */
export async function fitImage<Mime extends string>(source: Blob, mimeType: Mime, maxBytes: number, open = openImage): Promise<{ blob: Blob; mimeType: Mime | 'image/jpeg' }> {
  const image = await open(source)
  try {
    if (source.size <= maxBytes && image.width * image.height <= (UNCHANGED_PIXEL_LIMITS[mimeType] ?? 0)) return { blob: source, mimeType }
    for (const [edge, quality] of ATTEMPTS) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height))
      const blob = await image.toJpeg(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)), quality)
      if (blob.size <= maxBytes) return { blob, mimeType: 'image/jpeg' }
    }
    throw new ImageSizeError('The image could not be made small enough.')
  } finally {
    image.close()
  }
}
