import { SignIn } from '@clerk/nextjs'
import { Suspense } from 'react'

import { SignInQueryToast } from '@/components/auth/SignInQueryToast'

export default function SignInPage() {
  return (
    <div className="min-h-dvh flex min-w-0 items-center justify-center bg-background px-3 py-6">
      <Suspense fallback={null}>
        <SignInQueryToast />
      </Suspense>
      <SignIn
        appearance={{
          elements: {
            rootBox: 'min-w-0 max-w-full',
            cardBox: 'max-w-full',
          },
        }}
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
      />
    </div>
  )
}
