import type { Metadata } from 'next'
import Link from 'next/link'
import {
  Banknote,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react'

export const metadata: Metadata = {
  title: 'Help, delivery & returns',
  description:
    'How buying from THRIFTED works: cash on delivery, nationwide delivery from GH₵ 15, free pick-up in Accra and Kumasi, returns and how to reach the store.',
}

const FAQS = [
  {
    question: 'Do I need an account to order?',
    answer:
      'No — guest checkout works. An account keeps your order history, offers, saved pieces and messages with the store in one place, which makes tracking a delivery much easier.',
  },
  {
    question: 'How do I pay?',
    answer:
      'Cash on delivery, and only cash on delivery. Pay the rider when your order arrives, or pay in cash at the pick-up point when you collect. No card, Mobile Money or online payment is taken on this storefront.',
  },
  {
    question: 'What does each condition mean?',
    answer:
      'Like new means it looks unworn and has been washed and pressed. Great means light wear with no damage. Good means honest wear or a small mark — and any marks are always shown in the photo and mentioned in the description.',
  },
  {
    question: 'How do offers work?',
    answer:
      'You can offer any amount below the asking price from a product page. The store accepts or rejects from the owner dashboard, and you get a notification either way. An accepted offer can be paid for with cash on delivery at checkout.',
  },
  {
    question: 'What if a piece is sold?',
    answer:
      'Every piece is one of one, so once it is sold it is gone. Sold pieces stay visible with a “Sold” label for a short while so you can see what the stall has been clearing.',
  },
  {
    question: 'Is this the live THRIFTED store?',
    answer:
      'This build is the new frontend: sample data lives in your browser and no real payment is taken. The production version connects to the existing Firebase Authentication and Supabase backend; the integration notes ship in docs/FRONTEND_INTEGRATION.md.',
  },
] as const

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-14 pt-8 sm:px-6">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Help centre
        </p>
        <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Buying from THRIFTED
        </h1>
        <p className="mt-2 text-pretty text-[15px] font-medium leading-relaxed text-muted-foreground">
          Cash on delivery, nationwide delivery, free pick-up in Accra and Kumasi, and a store
          that answers its messages. Here is everything you need before you order.
        </p>
      </header>

      <section id="buying" aria-labelledby="buying-heading" className="mt-9 scroll-mt-36">
        <h2 id="buying-heading" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          How buying works
        </h2>
        <ol className="mt-4 space-y-3">
          {[
            {
              title: 'Pick your pieces',
              body: 'Browse the stall or use the search. Every piece is one of one: checked, washed and photographed before it is listed. Tap the heart to save it for later.',
            },
            {
              title: 'Add to cart or make an offer',
              body: 'Check out at the listed price, or send an offer below the asking price from the product page. The store replies to offers from the owner dashboard.',
            },
            {
              title: 'We confirm and pack',
              body: 'Orders are confirmed within opening hours. You can follow every step from your account — Received, Confirmed, Packed and On the way.',
            },
            {
              title: 'Pay cash on delivery or at pick-up',
              body: 'Nothing is taken online. Pay the rider when your order arrives, or pay in cash at Kantamanto Market or Adum when you collect.',
            },
          ].map((step, index) => (
            <li
              key={step.title}
              className="flex gap-3 rounded-lg border-2 border-line/20 bg-surface p-4"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-line bg-gold font-display text-sm font-extrabold text-ink">
                {index + 1}
              </span>
              <div>
                <h3 className="font-display text-lg font-extrabold leading-tight tracking-[-0.01em]">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="delivery" aria-labelledby="delivery-heading" className="mt-10 scroll-mt-36">
        <h2
          id="delivery-heading"
          className="font-display text-2xl font-extrabold tracking-[-0.02em]"
        >
          Delivery &amp; pick-up
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4">
            <Truck className="size-5 text-green-text" aria-hidden="true" />
            <h3 className="mt-2 font-display text-lg font-extrabold tracking-[-0.01em]">
              Nationwide delivery
            </h3>
            <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
              From GH₵ 15, free on orders over GH₵ 300. Orders are usually delivered within 1–3
              working days after they are confirmed, and the rider calls the phone number on your
              order.
            </p>
          </div>
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4">
            <MapPin className="size-5 text-green-text" aria-hidden="true" />
            <h3 className="mt-2 font-display text-lg font-extrabold tracking-[-0.01em]">
              Free pick-up
            </h3>
            <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
              Collect for free at Kantamanto Market in Accra or Adum in Kumasi, Monday to Saturday,
              7am – 6pm. Wait for the “Ready to collect” update on your order before you travel.
            </p>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg border-2 border-line/20 bg-surface-raised p-3.5 text-sm font-medium leading-relaxed text-muted-foreground">
          <Banknote className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
          Cash on delivery only. Your payment status stays “Unpaid · cash on delivery” until the
          order is handed over — then it becomes “Paid on delivery”.
        </p>
      </section>

      <section id="returns" aria-labelledby="returns-heading" className="mt-10 scroll-mt-36">
        <h2 id="returns-heading" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          Returns policy
        </h2>
        <div className="mt-4 rounded-xl border-2 border-line/20 bg-surface p-4">
          <RotateCcw className="size-5 text-green-text" aria-hidden="true" />
          <p className="mt-2 text-[15px] font-medium leading-relaxed">
            Every piece is checked, washed and photographed before it is listed, and any marks are
            shown honestly. If something arrives different from its description, message the store
            within 24 hours of delivery with your order number and a photo — we will swap it or
            take it back.
          </p>
          <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
            Because each piece is one of one, we cannot hold a piece for a change of mind. If you
            are unsure about fit, message us before ordering and we will send exact measurements.
          </p>
          <Link
            href="/account/messages"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Message the store about an order
          </Link>
        </div>
      </section>

      <section id="contact" aria-labelledby="contact-heading" className="mt-10 scroll-mt-36">
        <h2 id="contact-heading" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          Contact &amp; support
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4">
            <Phone className="size-4 text-green-text" aria-hidden="true" />
            <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              Call or WhatsApp
            </p>
            <p className="mt-0.5 text-sm font-extrabold">+233 24 000 0000</p>
          </div>
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4">
            <Mail className="size-4 text-green-text" aria-hidden="true" />
            <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              Email
            </p>
            <p className="mt-0.5 break-all text-sm font-extrabold">hello@thrifted.gh</p>
          </div>
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4">
            <Clock className="size-4 text-green-text" aria-hidden="true" />
            <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              Opening hours
            </p>
            <p className="mt-0.5 text-sm font-extrabold">Mon–Sat, 7am – 6pm</p>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 text-sm font-medium leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
          Signed-in customers get the fastest answer by messaging from an order in{' '}
          <Link href="/account/orders" className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold">
            Your orders
          </Link>
          .
        </p>
      </section>

      <section id="faq" aria-labelledby="faq-heading" className="mt-10 scroll-mt-36">
        <h2 id="faq-heading" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          Common questions
        </h2>
        <div className="mt-4 space-y-2.5">
          {FAQS.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-lg border-2 border-line/20 bg-surface open:border-line"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-extrabold marker:hidden [&::-webkit-details-marker]:hidden">
                {faq.question}
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-md border-2 border-line text-sm font-extrabold transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="px-4 pb-4 text-sm font-medium leading-relaxed text-muted-foreground">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      <div className="mt-10 flex flex-col items-start gap-3 rounded-xl border-2 border-line bg-gold p-5 text-ink shadow-hard-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-xl font-extrabold tracking-[-0.01em]">Ready to shop?</p>
          <p className="mt-0.5 text-sm font-medium text-ink/80">
            New pieces land every Friday at 9am, and they go fast.
          </p>
        </div>
        <Link
          href="/shop"
          className="inline-flex h-12 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-ink px-5 text-[15px] font-extrabold text-paper shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          Shop new arrivals
        </Link>
      </div>
    </div>
  )
}
