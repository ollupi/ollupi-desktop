import { cn } from '@ollupi/ui'
import { PageHeader } from './Page'
import type { HTMLAttributes, ReactNode, Ref } from 'react'

/** Wide screens keep navigation beside the content. Narrow screens scroll
 * the same navigation horizontally, independently of the content. */
export function NavPage({
  title,
  actions,
  nav,
  wideNavOnly = false,
  panel,
  scrollRef,
  children,
}: {
  title: ReactNode
  /** At the title bar's right end, over the column's right edge. */
  actions?: ReactNode
  nav: ReactNode
  /** Narrow windows use the title bar picker instead. */
  wideNavOnly?: boolean
  /** The column's attributes, e.g. its tabpanel role and label. */
  panel?: HTMLAttributes<HTMLDivElement>
  scrollRef?: Ref<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <div className="@container/page flex h-full flex-col">
      <PageHeader title={title} actions={actions} />
      {/* One scroll area across the screen, so the wheel works over the margins too. */}
      <div ref={scrollRef} className="fade-edges min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="mx-auto flex w-full max-w-management flex-col @3xl/page:flex-row @3xl/page:items-start">
          <nav className={cn(
            'sticky top-0 z-10 shrink-0 overflow-auto bg-canvas px-4 py-3 [scrollbar-width:none] @3xl/page:max-h-[calc(100vh-7rem)] @3xl/page:w-48 @3xl/page:pt-5',
            wideNavOnly && 'hidden @3xl/page:block',
          )}>
            {nav}
          </nav>
          <div {...panel} className={cn('flex min-w-0 flex-1 flex-col gap-4 px-6 pb-16 @3xl/page:pl-2', wideNavOnly ? 'pt-5' : 'pt-2 @3xl/page:pt-5')}>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
