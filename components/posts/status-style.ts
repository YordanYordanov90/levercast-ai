import type { PostStatus } from '@/types/post'

export const postStatusStyle = {
  draft: { label: 'Draft', border: 'border-l-primary hover:bg-primary/5', badge: 'text-ember' },
  pending: { label: 'Pending', border: 'border-l-silver hover:bg-muted', badge: 'text-muted-foreground' },
  published: { label: 'Published', border: 'border-l-foreground hover:bg-muted', badge: 'text-foreground' },
} satisfies Record<PostStatus, { label: string; border: string; badge: string }>
