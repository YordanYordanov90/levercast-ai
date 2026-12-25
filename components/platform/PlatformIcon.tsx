import type { PlatformId } from './PlatformToggle'

export function PlatformIcon({ platform, className }: { platform: PlatformId; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      {platform === 'linkedin' ? (
        <>
          <rect
            x="1.5"
            y="1.5"
            width="21"
            height="21"
            rx="3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="7" cy="7" r="1.65" />
          <path d="M5.5 10h3v8.5h-3zM11 10h2.8v1.2C15.4 8.7 19 9 19 13v5.5h-3v-5c0-2-2-1.8-2 0v5h-3z" />
        </>
      ) : (
        <path
          fillRule="evenodd"
          d="M1 2h6.6l5.5 7.4L19.6 2H22l-7.8 8.9L23 22h-6.7l-6-8L3.4 22H1l8.2-9.5L1 2Zm3.5 1.7L17.1 20.3h2.4L6.9 3.7Z"
        />
      )}
    </svg>
  )
}
