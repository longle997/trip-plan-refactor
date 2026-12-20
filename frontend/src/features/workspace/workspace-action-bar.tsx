import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/utils'

export function WorkspaceActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(
    'fixed inset-x-0 bottom-[calc(var(--workspace-dock-height)+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 border-t border-border bg-background px-4 py-2.5 md:static md:border-0 md:bg-transparent md:p-0',
    className,
  )}>{children}</div>
}
