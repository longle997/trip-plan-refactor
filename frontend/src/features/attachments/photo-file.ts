import type { PhotoUpload } from '../../shared/lib/contracts'
import { fitImage } from './fit-image.ts'

// An upload must fit in a serverless request body once it is base64 encoded.
export const MAX_PHOTO_BYTES = 3_000_000
export const MAX_PHOTO_SOURCE_BYTES = 20_000_000
const formats = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const
const extensions = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' } as const

export function photoMime(file: Pick<File, 'name' | 'type' | 'size'>): PhotoUpload['mimeType'] | null {
  if (file.size < 1 || file.size > MAX_PHOTO_SOURCE_BYTES) return null
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  const proposed = file.type.toLowerCase() || (extension && extensions[extension as keyof typeof extensions])
  return formats.find(value => value === proposed) ?? null
}

export async function readPhoto(file: File): Promise<PhotoUpload> {
  const selected = photoMime(file)
  if (!selected) throw new Error('Unsupported photo.')
  const { blob, mimeType } = await fitImage(file, selected, MAX_PHOTO_BYTES)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    const fail = () => reject(new Error('The photo could not be read.'))
    reader.onerror = fail
    reader.onabort = fail
    reader.onload = () => {
      const encoded = typeof reader.result === 'string' ? reader.result.split(',', 2)[1] : undefined
      if (encoded) resolve({ mimeType, dataBase64: encoded })
      else fail()
    }
    reader.readAsDataURL(blob)
  })
}
