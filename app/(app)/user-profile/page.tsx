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
            rootBox: 'w-full max-w-5xl',
            cardBox: 'w-full max-w-full border border-border shadow-none',
          },
        }}
      />
    </WorkspacePage>
  )
}
