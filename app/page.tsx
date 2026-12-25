import type { Metadata } from "next"
import { Navbar } from '@/components/landing/navbar'
import { Hero } from '@/components/landing/hero'
import { AppPreview } from '@/components/landing/app-preview'
import { HowItWorks } from '@/components/landing/how-it-works'
import { Pricing } from '@/components/landing/pricing'
import { CTA } from '@/components/landing/cta'
import { Footer } from '@/components/landing/footer'

const title = "Levercast — One idea. Two distinct posts."
const description = "Turn rough notes into LinkedIn and X posts. Edit every word before you publish."

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "Levercast" },
  twitter: { card: "summary_large_image", title, description },
}

export default function Home() {
  return (
    <main className="@container/page min-h-screen">
      <Navbar />
      <Hero />
      <div className="mx-auto max-w-[1536px] px-4 page-sm:px-8">
        <AppPreview />
      </div>
      <HowItWorks />
      <Pricing />
      <CTA />
      <Footer />
    </main>
  )
}