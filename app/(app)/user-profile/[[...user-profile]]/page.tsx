'use client'

import { UserProfile } from '@clerk/nextjs'
import { WorkspacePage } from '@/components/ui/WorkspacePage'

export default function UserProfilePage() {
  return (
    <WorkspacePage title="Account">
      <p className="mb-6 text-muted-foreground">Manage your profile, security and active sessions.</p>
      <UserProfile
        path="/user-profile"
        routing="path"
        appearance={{
          elements: {
            badge: { color: 'var(--foreground)', backgroundColor: 'var(--muted)' },
            rootBox: { width: '100%', maxWidth: 'min(100%, 64rem)', minWidth: 0 },
            cardBox: { width: '100%', maxWidth: '100%', border: '1px solid var(--border)', boxShadow: 'none' },
          },
        }}
      />
    </WorkspacePage>
  )
}
