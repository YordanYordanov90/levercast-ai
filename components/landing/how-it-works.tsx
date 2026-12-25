const steps = [
  ['Write once', 'Start with rough notes or choose a saved template to guide your draft.'],
  [
    'Edit independently',
    'Expand the story for LinkedIn and keep the point short for X. Each version stays editable.',
  ],
  [
    'Publish deliberately',
    'Review the text and connected accounts before you confirm. Reference images stay with the draft.',
  ],
]

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="mx-auto grid scroll-mt-32 max-w-6xl gap-8 px-6 py-20 page-md:grid-cols-[1fr_2fr] page-md:py-32"
    >
      <h2 className="text-4xl font-semibold">How it works</h2>
      <dl className="divide-y">
        {steps.map(([title, detail]) => (
          <div key={title} className="py-6 first:pt-0">
            <dt className="text-xl font-semibold">{title}</dt>
            <dd className="mt-2 text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
