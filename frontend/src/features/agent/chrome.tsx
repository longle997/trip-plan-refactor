import { type ReactNode } from 'react'
import { SessionButton } from '@/features/session/session-button'
import { Brand } from '@/shared/ui/brand'
import { LanguagePicker } from '@/shared/ui/language-picker'

export function AgentChrome({ children }: { children: ReactNode }) {
  return <>
    <header className="border-b border-border/55 bg-card md:bg-background">
      <div className="mx-auto flex min-h-14 max-w-3xl items-center justify-between gap-x-3 px-4 py-1 sm:min-h-16 sm:px-8">
        <Brand compact />
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LanguagePicker compact />
          <SessionButton />
        </div>
      </div>
    </header>
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-8 sm:px-8">{children}</main>
  </>
}
