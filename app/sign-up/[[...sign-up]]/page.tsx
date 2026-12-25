import { SignUp } from '@clerk/nextjs';

export default function SignUpPage() {
  return (
    <div className="min-h-dvh flex min-w-0 items-center justify-center bg-background px-3 py-6">
      <SignUp
        appearance={{
          elements: {
            rootBox: 'min-w-0 max-w-full',
            cardBox: 'max-w-full',
          },
        }}
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
      />
    </div>
  );
}
