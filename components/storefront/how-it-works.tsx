import { Search, Smartphone, Truck } from 'lucide-react'

const STEPS = [
  {
    icon: Search,
    title: 'Find your fit',
    body: 'Search by brand, size or condition. Filter by category and see the real price in GH₵ right up front.',
  },
  {
    icon: Smartphone,
    title: 'Pay how you like',
    body: 'Mobile Money, card, or cash on pick-up. Your money is held until the piece is in your hands.',
  },
  {
    icon: Truck,
    title: 'Pick up or get it delivered',
    body: 'Free pick-up in Accra and Kumasi. Nationwide delivery in 1–3 days from GH₵ 15.',
  },
]

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="mt-14 scroll-mt-[6.5rem] border-y-2 border-ink bg-ink text-paper sm:mt-16"
    >
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-gold">
              How THRIFTED works
            </p>
            <h2
              id="how-heading"
              className="mt-1.5 text-balance font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl"
            >
              Cheap clothes, zero stress.
            </h2>
          </div>
          <p className="max-w-sm text-[15px] font-medium leading-relaxed text-paper/80">
            Every seller is verified, every piece is checked, and your money is only released
            when you are happy with what arrived.
          </p>
        </div>

        <ol className="mt-9 grid gap-8 sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon
            return (
              <li key={step.title} className="border-t-2 border-paper/20 pt-5 sm:pr-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg border-2 border-gold bg-gold/15 text-gold">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-gold">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-extrabold tracking-[-0.01em]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-paper/80">
                  {step.body}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
