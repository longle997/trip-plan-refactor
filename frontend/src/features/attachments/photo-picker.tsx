import { useEffect, useId, useRef, useState } from 'react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Label } from '@/shared/ui/label'
import { photoMime } from './photo-file'

export function PhotoPicker({ label, photo, invalid, onSelect }: {
  label: string
  photo?: File
  invalid: boolean
  onSelect: (file: File | undefined, invalid: boolean) => void
}) {
  const { t, language } = useLanguage()
  const vi = language === 'vi'
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!photo) {
      setPreview('')
      return undefined
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  return <div className="grid min-w-0 gap-1.5">
    <p className="text-xs font-semibold text-muted-foreground">{label} <span className="font-normal">· {t('optionalField')}</span></p>
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <input id={id} ref={input} type="file" className="peer sr-only"
        accept="image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp"
        aria-label={label} aria-invalid={invalid || undefined} aria-describedby={invalid ? id + '-error' : undefined}
        onChange={event => {
          const selected = event.currentTarget.files?.[0]
          const valid = selected !== undefined && photoMime(selected) !== null
          onSelect(valid ? selected : undefined, Boolean(selected && !valid))
        }} />
      <Label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border-subtle bg-card px-3 text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
        {vi ? 'Chọn ảnh' : 'Choose image'}
      </Label>
      {photo && <span className="min-w-0 wrap-anywhere text-xs text-muted-foreground">{photo.name}</span>}
      {(photo || invalid) && <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
        if (input.current) input.current.value = ''
        onSelect(undefined, false)
        input.current?.focus()
      }}>{vi ? 'Bỏ ảnh đã chọn' : 'Clear selected image'}</Button>}
    </div>
    {preview && <img src={preview} alt="" className="h-[72px] w-24 rounded-md border border-border-subtle object-cover object-top" />}
    {invalid && <p id={id + '-error'} role="alert" className="text-sm text-destructive">
      {vi ? 'Chọn ảnh PNG, JPEG, GIF hoặc WebP không quá 20 MB.' : 'Choose a PNG, JPEG, GIF, or WebP image up to 20 MB.'}
    </p>}
  </div>
}
