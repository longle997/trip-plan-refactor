import { useState, type FormEvent } from 'react'
import { Link2 } from 'lucide-react'
import { pastedTripPath } from '@/features/sharing/share-link'
import { cn } from '@/shared/lib/utils'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export const sharedTripField = 'shared-trip-link'

export function OpenSharedTrip({ quick = false }: { quick?: boolean }) {
  const { t } = useLanguage()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const path = pastedTripPath(value, window.location.origin)
    if (!path) {
      setInvalid(true)
      return
    }
    window.location.assign(path)
  }

  return <section aria-labelledby="open-trip-title"
    className={cn("grid gap-8 rounded-2xl border border-border/60 bg-card p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center md:gap-6 md:px-6 md:py-6", quick && "md:p-8")}>
    <div>
      {quick && <p className="mb-1.5 flex items-center gap-1.5 text-base tracking-wide text-muted-foreground uppercase"><Link2 aria-hidden="true" className="size-4" />{t('quickAccess')}</p>}
      <h2 id="open-trip-title" className="text-2xl leading-tight font-bold tracking-tight">{t(quick ? 'openExistingTrip' : 'openFromShare')}</h2>
      <p className="mt-1.5 text-muted-foreground">{t(quick ? 'quickAccessDescription' : 'openFromShareDescription')}</p>
    </div>
    <form onSubmit={submit} className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="relative min-w-0">
        <Label htmlFor={sharedTripField} className={quick ? "mb-2" : "sr-only"}>{t('sharedTripLink')}</Label>
        <Link2 aria-hidden="true" className="pointer-events-none absolute bottom-4 left-3.5 size-4" />
        <Input id={sharedTripField} className="h-12 pl-10 shadow-none" value={value}
          placeholder={t('sharedTripPlaceholder')} maxLength={2048} autoComplete="off" autoCapitalize="none" spellCheck={false}
          aria-invalid={invalid} aria-describedby={invalid ? 'invalid-trip-link' : undefined}
          onChange={event => { setValue(event.target.value); setInvalid(false) }} />
      </div>
      <Button type="submit" disabled={!value.trim()} className="min-h-11 md:min-h-12 md:self-end md:px-6 disabled:bg-border disabled:text-muted-foreground disabled:opacity-100">{t('openTrip')}</Button>
      {invalid && <p id="invalid-trip-link" role="alert" className="text-sm text-destructive md:col-span-2">{t('invalidSharedTripLink')}</p>}
    </form>
  </section>
}
