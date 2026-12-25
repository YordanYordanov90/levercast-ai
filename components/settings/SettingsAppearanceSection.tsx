'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/theme/ThemeProvider'

export function SettingsAppearanceSection() {
  const { theme, setTheme } = useTheme()
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-7">
      <div>
        <h2 className="text-xl font-semibold">Appearance</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a theme for this browser.</p>
      </div>
      <div role="group" aria-label="Theme" className="flex rounded-lg bg-muted p-1">
        {(['light', 'dark'] as const).map((value) => {
          const Icon = value === 'light' ? Sun : Moon
          return (
            <button
              type="button"
              key={value}
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
            >
              <Icon aria-hidden="true" className="size-4" />
              {value === 'light' ? 'Light' : 'Dark'}
            </button>
          )
        })}
      </div>
    </section>
  )
}
