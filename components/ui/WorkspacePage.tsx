import type { ReactNode } from 'react'

interface WorkspacePageProps {
  title: string
  actions?: ReactNode
  children: ReactNode
}

export function WorkspacePage({ title, actions, children }: WorkspacePageProps) {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-8 xl:px-14 xl:pt-14 xl:pb-10">
      <header className="mb-9 flex flex-wrap items-center justify-between gap-4 xl:mb-12">
        <h1 className="text-3xl font-semibold xl:text-[3.25rem] xl:leading-tight">{title}</h1>
        {actions}
      </header>
      {children}
    </div>
  )
}
