import { useEffect, useId, useRef, useState } from 'react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Label } from '@/shared/ui/label'
import { photoMime } from './photo-file'

export function PhotoPicker({ label, photo, photos, invalid, multiple = false, onSelect, onSelectFiles }: {
  label: string
  photo?: File
  photos?: File[]
  invalid: boolean
  multiple?: boolean
  onSelect?: (file: File | undefined, invalid: boolean) => void
  onSelectFiles?: (files: File[], invalid: boolean) => void
}) {
  const { t, language } = useLanguage()
  const vi = language === 'vi'
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const selected = multiple ? photos ?? [] : photo ? [photo] : []
  const [previews, setPreviews] = useState<string[]>([])
  useEffect(() => {
    const urls = selected.map(file => URL.createObjectURL(file))
    setPreviews(urls)
    return () => { urls.forEach(url => URL.revokeObjectURL(url)) }
  }, [selected.map(file => `${file.name}:${file.size}:${file.lastModified}`).join('|')])

  function apply(files: FileList | null) {
    const picked = Array.from(files ?? [])
    const valid = picked.filter(file => photoMime(file) !== null)
    const invalidPick = picked.length > 0 && valid.length !== picked.length
    if (multiple) onSelectFiles?.(valid, invalidPick)
    else onSelect?.(valid[0], invalidPick)
  }

  return <div className="grid min-w-0 gap-1.5">
    <p className="text-xs font-semibold text-muted-foreground">{label} <span className="font-normal">· {t('optionalField')}</span></p>
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <input id={id} ref={input} type="file" className="peer sr-only" multiple={multiple}
        accept="image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp"
        aria-label={label} aria-invalid={invalid || undefined} aria-describedby={invalid ? id + '-error' : undefined}
        onChange={event => apply(event.currentTarget.files)} />
      <Label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border-subtle bg-card px-3 text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
        {multiple ? (vi ? 'Chọn ảnh' : 'Choose images') : (vi ? 'Chọn ảnh' : 'Choose image')}
      </Label>
      {selected.length > 0 && <span className="min-w-0 wrap-anywhere text-xs text-muted-foreground">
        {multiple ? selected.map(file => file.name).join(', ') : selected[0].name}
      </span>}
      {(selected.length > 0 || invalid) && <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
        if (input.current) input.current.value = ''
        if (multiple) onSelectFiles?.([], false)
        else onSelect?.(undefined, false)
        input.current?.focus()
      }}>{vi ? 'Bỏ ảnh đã chọn' : 'Clear selected image'}</Button>}
    </div>
    {previews.length > 0 && <div className="flex flex-wrap gap-2">
      {previews.map(src => <img key={src} src={src} alt="" className="h-[72px] w-24 rounded-md border border-border-subtle object-cover object-top" />)}
    </div>}
    {invalid && <p id={id + '-error'} role="alert" className="text-sm text-destructive">
      {vi ? 'Chọn ảnh PNG, JPEG, GIF hoặc WebP không quá 20 MB.' : 'Choose a PNG, JPEG, GIF, or WebP image up to 20 MB.'}
    </p>}
  </div>
}
