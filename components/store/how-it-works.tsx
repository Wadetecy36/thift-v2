import Link from 'next/link'
import { ArrowRight, Banknote, ShoppingBag, Truck } from 'lucide-react'

const STEPS = [
  {
    icon: ShoppingBag,
    title: 'Pick your pieces',
    body: 'Every piece is one of one — checked, washed and photographed before it goes live. Save the ones you like or make an offer.',
  },
  {
    icon: Banknote,
    title: 'Pay cash on delivery',
    body: 'No online payment needed. Pay the rider when your order arrives, or pay at the pick-up point when you collect it.',
  },
  {
    icon: Truck,
    title: 'Delivered or picked up',
    body: 'Nationwide delivery from GH₵ 15, free over GH₵ 300. Or collect for free at Kantamanto Market (Accra) and Adum (Kumasi).',
  },
] as const

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="mt-14 scroll-mt-32 border-y-2 border-line bg-inverse text-inverse-foreground sm:mt-16"
    >
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-gold">
          How THRIFTED works
        </p>
        <h2
          id="how-heading"
          className="mt-2 text-balance font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl"
        >
          Three steps, cash on delivery.
        </h2>

        <ol className="mt-8 grid gap-8 sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon
            return (
              <li key={step.title} className="border-t-2 border-inverse-foreground/20 pt-5">
                <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold">
                  Step {index + 1}
                </span>
                <div className="mt-2 flex items-center gap-2.5">
                  <Icon className="size-5 shrink-0 text-gold" aria-hidden="true" />
                  <h3 className="font-display text-xl font-extrabold tracking-[-0.01em]">
                    {step.title}
                  </h3>
                </div>
                <p className="mt-2 text-[15px] font-medium leading-relaxed text-inverse-foreground/80">
                  {step.body}
                </p>
              </li>
            )
          })}
        </ol>

        <Link
          href="/help#buying"
          className="mt-7 inline-flex items-center gap-1.5 text-sm font-extrabold text-gold underline decoration-2 underline-offset-4 hover:decoration-inverse-foreground focus-visible:outline-gold"
        >
          Read the full buying guide
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
