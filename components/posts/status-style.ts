import type { PostStatus } from '@/types/post'

export const postStatusStyle = {
  draft: { label: 'Draft', dot: 'bg-silver' },
  pending: { label: 'Pending', dot: 'bg-primary' },
  published: { label: 'Published', dot: 'bg-green-600' },
} satisfies Record<PostStatus, { label: string; dot: string }>
