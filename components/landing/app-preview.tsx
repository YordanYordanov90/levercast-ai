import { PlatformIcon } from '@/components/platform/PlatformIcon'

export function AppPreview() {
  return (
    <figure
      id="product"
      className="grid scroll-mt-32 rounded-2xl border bg-card py-2 text-lg leading-snug md:grid-cols-[minmax(0,39%)_minmax(0,1fr)] md:py-6 md:text-[clamp(1rem,1.95vw,1.875rem)]"
    >
      <figcaption className="px-5 py-5 md:px-10 md:py-3 xl:pr-16">
        <span className="mb-5 block text-[0.88em] font-medium text-muted-foreground">Original idea</span>
        We spent three months building. Our best decision was talking to customers every Friday.
      </figcaption>
      <dl className="divide-y border-t md:border-t-0 md:border-l">
        <div className="flex gap-5 p-5 md:gap-8 md:px-10 md:pt-3 md:pb-8">
          <dt>
            <PlatformIcon platform="linkedin" className="mt-1 size-[1.25em]" />
            <span className="sr-only">LinkedIn</span>
          </dt>
          <dd>
            Every Friday, we closed the roadmap and called a customer. Three months later, that habit shaped
            what we shipped.
          </dd>
        </div>
        <div className="flex gap-5 p-5 md:gap-8 md:px-10 md:pt-8 md:pb-3">
          <dt>
            <PlatformIcon platform="twitter" className="mt-1 size-[1.25em]" />
            <span className="sr-only">X</span>
          </dt>
          <dd>Our best product ritual? A Friday call with a customer.</dd>
        </div>
      </dl>
    </figure>
  )
}
