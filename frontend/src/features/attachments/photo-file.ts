import type { PhotoUpload } from '../../shared/lib/contracts'

export const MAX_PHOTO_BYTES = 4_500_000
const formats = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const
const extensions = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' } as const

export function photoMime(file: Pick<File, 'name' | 'type' | 'size'>): PhotoUpload['mimeType'] | null {
  if (file.size < 1 || file.size > MAX_PHOTO_BYTES) return null
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  const proposed = file.type.toLowerCase() || (extension && extensions[extension as keyof typeof extensions])
  return formats.find(value => value === proposed) ?? null
}

export function readPhoto(file: File): Promise<PhotoUpload> {
  const mimeType = photoMime(file)
  if (!mimeType) return Promise.reject(new Error('Unsupported photo.'))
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
    reader.readAsDataURL(file)
  })
}
