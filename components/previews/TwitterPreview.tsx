import { PlatformPreview, type PreviewProps } from './PlatformPreview'

export function TwitterPreview({ authorHandle, ...props }: PreviewProps & { authorHandle?: string }) {
  return (
    <PlatformPreview
      platform="twitter"
      byline={authorHandle && `@${authorHandle.replace(/^@/, '')}`}
      {...props}
    />
  )
}
