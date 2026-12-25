import { PlatformIcon } from '@/components/platform/PlatformIcon'

export function AppPreview() {
  return (
    <figure
      id="product"
      className="grid scroll-mt-32 rounded-2xl border bg-card py-2 text-lg leading-snug page-md:grid-cols-[minmax(0,39%)_minmax(0,1fr)] page-md:py-6 page-md:text-[clamp(1rem,1.95cqw,1.875rem)]"
    >
      <figcaption className="px-5 py-5 page-md:px-10 page-md:py-3 page-xl:pr-16">
        <span className="mb-5 block text-[0.88em] font-medium text-muted-foreground">Original idea</span>
        We spent three months building. Our best decision was talking to customers every Friday.
      </figcaption>
      <dl className="divide-y border-t page-md:border-t-0 page-md:border-l">
        <div className="flex gap-5 p-5 page-md:gap-8 page-md:px-10 page-md:pt-3 page-md:pb-8">
          <dt>
            <PlatformIcon platform="linkedin" className="mt-1 size-[1.25em]" />
            <span className="sr-only">LinkedIn</span>
          </dt>
          <dd>
            Every Friday, we closed the roadmap and called a customer. Three months later, that habit shaped
            what we shipped.
          </dd>
        </div>
        <div className="flex gap-5 p-5 page-md:gap-8 page-md:px-10 page-md:pt-8 page-md:pb-3">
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
