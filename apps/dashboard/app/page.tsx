import Link from "next/link";
import { DEMO } from "@webassist/database";
import {
  ArrowRight,
  ChatCircleDots,
  CheckCircle,
  Code,
  FileText,
  GlobeHemisphereEast,
  GraduationCap,
  LockKey,
  ShieldCheck,
  Translate,
  UserSwitch,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import { FloatingNav } from "../components/floating-nav";
import { RevealSection } from "../components/reveal-section";
import { TaglineReveal } from "../components/tagline-reveal";
import { FaqAccordion, type FaqItem } from "../components/landing/faq-accordion";
import { HeroPreview } from "../components/landing/hero-preview";

const benefits = [
  {
    index: "01",
    icon: ShieldCheck,
    tag: "Strict fallback threshold",
    title: "Zero invented prices or policies",
    detail:
      "Every reply pulls strictly from your uploaded pages and FAQs. When a fact is missing, the assistant uses your fallback message instead of guessing.",
  },
  {
    index: "02",
    icon: Translate,
    tag: "Bangla · English · Banglish",
    title: "Bangla, English, and Banglish ready",
    detail:
      "Visitors ask naturally in Romanized Banglish, Bengali script, or English and receive clear grounded answers in the language they prefer.",
  },
  {
    index: "03",
    icon: GraduationCap,
    tag: "One reply indexes globally",
    title: "Teach a missing answer once",
    detail:
      "Unanswered questions group into topics inside your dashboard. Write one short reply and your assistant indexes it for every future visitor.",
  },
  {
    index: "04",
    icon: UserSwitch,
    tag: "Live session handover",
    title: "Human handover inside the same chat",
    detail:
      "When a visitor asks about live stock or custom orders, they tap once to reach your team and your reply streams straight back into their tab.",
  },
];

const steps = [
  {
    step: "01",
    icon: GlobeHemisphereEast,
    title: "Register your website domain",
    detail:
      "Add your store or company domain to generate a public website key and an origin allowlist locked to your host.",
  },
  {
    step: "02",
    icon: FileText,
    title: "Add your policies, pages, and FAQs",
    detail:
      "Submit website URLs, paste delivery and return policies, or enter FAQs. Each source chunks, embeds, and indexes with clear status.",
  },
  {
    step: "03",
    icon: Code,
    title: "Paste one script tag before body close",
    detail:
      "The Shadow DOM widget loads without touching your existing CSS. Works on Shopify, WordPress, Next.js, and custom HTML.",
  },
];

const faqItems: FaqItem[] = [
  {
    question: "Will the assistant ever make up prices or live stock?",
    answer:
      "No. System instructions restrict the model to retrieved chunks from your own knowledge base. When evidence is absent or below the confidence threshold, it responds with your configured fallback message and offers human handover.",
  },
  {
    question: "Does it understand Bangla and Romanized Banglish?",
    answer:
      "Yes. Visitors can type in English, Bengali script, or Banglish such as delivery charge outside Dhaka koto. You can match the visitor language automatically or lock responses to Bangla or English.",
  },
  {
    question: "How do I install the widget on Shopify, WordPress, or custom HTML?",
    answer:
      "Copy one script tag containing your public website key and paste it before the closing body tag of your site. No framework dependency or build step is required.",
  },
  {
    question: "Can the chat widget break my website styles?",
    answer:
      "No. The widget renders inside an isolated Shadow DOM root, so host page stylesheets cannot alter the widget and widget styles never leak into your store layout.",
  },
  {
    question: "What happens when a visitor asks something not in my knowledge base?",
    answer:
      "The assistant tells the visitor it does not have that information, offers a button to connect with your team, and logs the question in your Teach queue so you can add the answer once.",
  },
  {
    question: "How is my business data kept separate from other tenants?",
    answer:
      "Every query filters by organization and website inside Postgres and pgvector, backed by Row Level Security policies and automated tenant isolation tests.",
  },
  {
    question: "How are monthly AI messages counted?",
    answer:
      "One visitor question processed by the AI counts as one billable message. Human team replies and failed requests do not consume your monthly AI allowance.",
  },
  {
    question: "What plans are available during early access?",
    answer:
      "Illustrative pilot tiers start with a Free plan of 100 monthly AI messages and scale through Starter, Growth, and Business tiers. Final prices are confirmed before paid checkout activates.",
  },
];

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqItems.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function LandingPage() {
  const previewEnabled = process.env.NODE_ENV !== "production";

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <FloatingNav />

      <main id="main-content">
        {/* 1. HERO (Above the fold: headline, subheadline, ONE primary CTA, one proof signal, interactive preview) */}
        <section aria-labelledby="hero-heading" className="px-4 pt-32 pb-16 sm:pt-40 sm:pb-24">
          <div className="mx-auto max-w-[1120px] flex flex-col items-center text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#313131] bg-[#181818] px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-[#34D399]" aria-hidden="true" />
              <span className="caption-4 text-[#E4E4E7]">Grounded website support · Built for online stores</span>
            </div>

            <h1
              id="hero-heading"
              className="heading-1 hero-heading-gradient max-w-[680px]"
            >
              Answer visitor questions
              <br />
              from your own policies,
              <br />
              without guessing.
            </h1>

            <p className="body-3 mt-6 max-w-[680px] text-[#A1A1AA]">
              Connect your website, upload your delivery and return rules, and add one script tag.
              WebAssist AI replies in Bangla, English, and Banglish, cites the source, and hands off
              to your team whenever an answer is missing.
            </p>

            {/* Single primary CTA above the fold (A4) */}
            <div className="mt-8">
              <Link href="/dashboard" className="btn-primary button-md">
                Open live workspace
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </Link>
            </div>

            {/* Single concise factual proof signal (A2, B8) */}
            <p className="caption-2 mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[#A1A1AA]">
              <span className="inline-flex items-center gap-2">
                <CheckCircle size={16} weight="fill" aria-hidden="true" className="text-[#34D399]" />
                Grounded in your policies
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle size={16} weight="fill" aria-hidden="true" className="text-[#34D399]" />
                Bangla, English, and Banglish
              </span>
              <span className="inline-flex items-center gap-2">
                <LockKey size={16} weight="fill" aria-hidden="true" className="text-[#34D399]" />
                Isolated per tenant
              </span>
            </p>

            <HeroPreview demoPublicKey={DEMO.publicKey} previewEnabled={previewEnabled} />
          </div>
        </section>

        {/* 2. PROBLEM TO SOLUTION (A2 section 6) */}
        <RevealSection ariaLabelledBy="problem-heading" className="px-4 py-16 sm:py-24">
          <div className="mx-auto max-w-[1120px]">
            <div className="max-w-[680px]">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Why it matters</p>
              <h2 id="problem-heading" className="heading-3 mt-2 text-[#FFFFFF]">
                Stop answering the same delivery and return questions by hand.
              </h2>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2">
              <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#F87171]">
                    <WarningCircle size={20} weight="regular" aria-hidden="true" />
                  </span>
                  <h3 className="title-1 text-[#FFFFFF]">Without grounded support</h3>
                </div>
                <ul className="mt-6 grid gap-4 list-none p-0 m-0">
                  <li className="body-6 text-[#A1A1AA]">
                    Support staff repeat inside Dhaka and outside Dhaka delivery charges dozens of times every day.
                  </li>
                  <li className="body-6 text-[#A1A1AA]">
                    Generic chatbots invent prices, promise unavailable sizes, and frustrate shoppers.
                  </li>
                  <li className="body-6 text-[#A1A1AA]">
                    Unanswered visitor questions disappear into old chats without ever improving your help content.
                  </li>
                </ul>
              </article>

              <article className="rounded-3xl border border-[#E8C547]/40 bg-[#131209] p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E8C547]/40 bg-[#181818] text-[#E8C547]">
                    <CheckCircle size={20} weight="fill" aria-hidden="true" />
                  </span>
                  <h3 className="title-1 text-[#FFFFFF]">With WebAssist AI</h3>
                </div>
                <ul className="mt-6 grid gap-4 list-none p-0 m-0">
                  <li className="body-6 text-[#E4E4E7]">
                    Hybrid retrieval pulls the exact policy paragraph from your store knowledge base and cites the source.
                  </li>
                  <li className="body-6 text-[#E4E4E7]">
                    When a fact is missing, the assistant gives a clear fallback and offers a single click human handover.
                  </li>
                  <li className="body-6 text-[#E4E4E7]">
                    Repeated gaps surface in your Teach queue so one short reply trains the assistant for future visitors.
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </RevealSection>

        {/* 3. BENEFITS (A2 section 7 — 4 outcome driven cards) */}
        <RevealSection id="benefits" ariaLabelledBy="benefits-heading" className="px-4 py-16 sm:py-24">
          <div className="mx-auto max-w-[1120px]">
            <div className="max-w-[680px]">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Outcomes</p>
              <h2 id="benefits-heading" className="heading-3 mt-2 text-[#FFFFFF]">
                Built for dependable answers, transparent spend, and human control.
              </h2>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {benefits.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <article
                    key={benefit.title}
                    className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-6 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#E8C547]/60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#E8C547]">
                          <Icon size={20} weight="regular" aria-hidden="true" />
                        </span>
                        <span className="caption-4 font-mono text-[#71717a]">{benefit.index}</span>
                      </div>
                      <h3 className="heading-6 mt-4 text-[#FFFFFF]">{benefit.title}</h3>
                      <p className="body-6 mt-2 text-[#A1A1AA]">{benefit.detail}</p>
                    </div>
                    <p className="caption-5 font-mono text-[#A1A1AA] border-t border-[#313131] pt-3">
                      {benefit.tag}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </RevealSection>

        {/* 4. MANDATORY TAGLINE REVEAL SECTION (B11 — word by word scroll activation) */}
        <TaglineReveal
          eyebrow="Our standard"
          lines={[
            "Support that reads your policies,",
            "admits what it does not know,",
            "and learns every time you reply.",
          ]}
        />

        {/* 5. HOW IT WORKS (A2 section 8 — 3 steps) */}
        <RevealSection id="how-it-works" ariaLabelledBy="how-heading" className="px-4 py-16 sm:py-24">
          <div className="mx-auto max-w-[1120px]">
            <div className="max-w-[680px]">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">How it works</p>
              <h2 id="how-heading" className="heading-3 mt-2 text-[#FFFFFF]">
                Go live on your store in three simple steps.
              </h2>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {steps.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.step}
                    className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-6 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#E8C547]/60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#FFFFFF]">
                          <Icon size={20} weight="regular" aria-hidden="true" />
                        </span>
                        <span className="caption-3 font-mono text-[#E8C547]">{item.step}</span>
                      </div>
                      <h3 className="title-1 mt-4 text-[#FFFFFF]">{item.title}</h3>
                      <p className="body-6 mt-2 text-[#A1A1AA]">{item.detail}</p>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Concrete snippet example — outer rounded-2xl (16px) with p-2 (8px) -> inner rounded-lg (8px) */}
            <div className="mt-6 rounded-2xl border border-[#313131] bg-[#181818] p-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#1F1F1F] px-4 py-3">
                <span className="caption-3 text-[#E8C547]">Install snippet</span>
                <span className="caption-5 font-mono text-[#A1A1AA]">Shadow DOM · Zero CSS collision</span>
              </div>
              <pre className="m-0 overflow-x-auto px-4 py-4 font-mono caption-2 text-[#E4E4E7]">
                <code>{`<script src="https://cdn.webassist.example/widget.js" data-website-key="wa_live_PUBLIC_KEY" defer></script>`}</code>
              </pre>
            </div>
          </div>
        </RevealSection>

        {/* 6. SOCIAL PROOF & PILOT WALKTHROUGH (A2 section 9 — honest per B8, zero invented quotes) */}
        <RevealSection ariaLabelledBy="proof-heading" className="px-4 py-16 sm:py-24">
          <div className="mx-auto max-w-[1120px]">
            <div className="max-w-[680px]">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Pilot verification</p>
              <h2 id="proof-heading" className="heading-3 mt-2 text-[#FFFFFF]">
                Tested on real store policies before onboarding commercial pilots.
              </h2>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {/* Working reference scenario from the seeded codebase */}
              <article className="md:col-span-2 rounded-3xl border border-[#313131] bg-[#181818] p-6">
                <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Reference store setup</p>
                <h3 className="heading-5 mt-2 text-[#FFFFFF]">Dhaka Threads reference workspace</h3>
                <p className="body-6 mt-2 text-[#A1A1AA]">
                  Explore a live store workspace seeded with delivery rules, return windows, and panjabi size guides.
                  Test real questions, watch unanswered gaps cluster, and reply to a waiting handover.
                </p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                    <p className="caption-5 text-[#A1A1AA]">Inside Dhaka</p>
                    <p className="title-2 mt-1 font-mono text-[#FFFFFF]">60 taka</p>
                    <p className="caption-5 mt-1 text-[#A1A1AA]">1 to 2 working days</p>
                  </div>
                  <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                    <p className="caption-5 text-[#A1A1AA]">Outside Dhaka</p>
                    <p className="title-2 mt-1 font-mono text-[#E8C547]">120 taka</p>
                    <p className="caption-5 mt-1 text-[#A1A1AA]">3 to 5 working days</p>
                  </div>
                  <div className="rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                    <p className="caption-5 text-[#A1A1AA]">Return window</p>
                    <p className="title-2 mt-1 font-mono text-[#34D399]">7 days</p>
                    <p className="caption-5 mt-1 text-[#A1A1AA]">Unused with tags</p>
                  </div>
                </div>
              </article>

              {/* Honest marked placeholder per B8 (never invent testimonials or customer counts) */}
              <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-6">
                <div>
                  <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Pilot cohort slot</p>
                  <p className="body-3 mt-4 text-[#E4E4E7]">
                    {`"{{pilot_testimonial}}"`}
                  </p>
                </div>
                <div className="border-t border-[#313131] pt-4">
                  <p className="title-4 text-[#FFFFFF]">{`{{pilot_customer_name}}`}</p>
                  <p className="caption-5 mt-1 text-[#A1A1AA]">
                    {`{{pilot_store_name}} · {{pilot_resolution_rate}}`}
                  </p>
                  <p className="caption-5 mt-3 text-[#71717a]">
                    Reserved for verified pilot metrics once Phase 7 store validation completes.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </RevealSection>

        {/* 7. FAQ (A2 section 10 — 8 questions) */}
        <RevealSection id="faq" ariaLabelledBy="faq-heading" className="px-4 py-16 sm:py-24">
          <div className="mx-auto max-w-[800px]">
            <div className="mb-8">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Questions</p>
              <h2 id="faq-heading" className="heading-3 mt-2 text-[#FFFFFF]">
                Everything store owners ask before installing.
              </h2>
            </div>

            <FaqAccordion items={faqItems} />
          </div>
        </RevealSection>

        {/* 8. RISK REVERSAL (A2 section 11 — warm dark surface #131209 from B4) */}
        <RevealSection ariaLabelledBy="risk-heading" className="px-4 py-12">
          <div className="mx-auto max-w-[1120px] rounded-3xl border border-[#E8C547]/40 bg-[#131209] p-6 sm:p-10">
            <div className="grid gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-center">
              <div>
                <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Low risk start</p>
                <h2 id="risk-heading" className="heading-4 mt-2 text-[#FFFFFF]">
                  Start on the Free tier with hard usage caps.
                </h2>
                <p className="body-6 mt-3 text-[#A1A1AA]">
                  Test WebAssist AI with your own policies before committing to a paid tier. No credit card is
                  required, monthly message limits stop unexpected provider spend, and removing the widget takes
                  deleting a single script line.
                </p>
              </div>
              <ul className="grid gap-3 list-none p-0 m-0">
                <li className="flex items-center gap-3 rounded-xl border border-[#313131] bg-[#181818] px-4 py-3">
                  <CheckCircle size={18} weight="fill" aria-hidden="true" className="shrink-0 text-[#34D399]" />
                  <span className="body-5 text-[#FFFFFF]">100 monthly AI messages on the Free plan</span>
                </li>
                <li className="flex items-center gap-3 rounded-xl border border-[#313131] bg-[#181818] px-4 py-3">
                  <CheckCircle size={18} weight="fill" aria-hidden="true" className="shrink-0 text-[#34D399]" />
                  <span className="body-5 text-[#FFFFFF]">Human team replies never count against limits</span>
                </li>
                <li className="flex items-center gap-3 rounded-xl border border-[#313131] bg-[#181818] px-4 py-3">
                  <CheckCircle size={18} weight="fill" aria-hidden="true" className="shrink-0 text-[#34D399]" />
                  <span className="body-5 text-[#FFFFFF]">Cancel or remove your embed script anytime</span>
                </li>
              </ul>
            </div>
          </div>
        </RevealSection>

        {/* 9. FINAL CTA (A2 section 12 — identical primary action to hero) */}
        <RevealSection ariaLabelledBy="final-cta-heading" className="px-4 py-20 sm:py-24">
          <div className="mx-auto max-w-[680px] text-center">
            <h2 id="final-cta-heading" className="heading-2 text-[#FFFFFF]">
              Ready to test your policies?
            </h2>
            <p className="body-3 mt-4 text-[#A1A1AA]">
              Open the workspace, add a page or FAQ, and preview the assistant in your browser right now.
            </p>
            <div className="mt-8">
              <Link href="/dashboard" className="btn-primary button-md">
                Open live workspace
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </RevealSection>
      </main>

      {/* B10 Footer with legal links and zero dead links */}
      <footer className="border-t border-[#313131] bg-[#000000] px-4 py-12">
        <div className="mx-auto max-w-[1120px] flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8C547] bg-[#E8C547]">
              <ChatCircleDots size={16} weight="fill" aria-hidden="true" className="text-[#000000]" />
            </span>
            <div>
              <p className="title-4 text-[#FFFFFF]">WebAssist AI</p>
              <p className="caption-5 text-[#A1A1AA]">Grounded website support assistant</p>
            </div>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6">
            <Link href="/dashboard" className="caption-1 text-[#A1A1AA] transition-colors duration-300 hover:text-[#FFFFFF]">
              Workspace
            </Link>
            <Link href="/billing" className="caption-1 text-[#A1A1AA] transition-colors duration-300 hover:text-[#FFFFFF]">
              Plans and billing
            </Link>
            <Link href="/legal/privacy" className="caption-1 text-[#A1A1AA] transition-colors duration-300 hover:text-[#FFFFFF]">
              Privacy
            </Link>
            <Link href="/legal/terms" className="caption-1 text-[#A1A1AA] transition-colors duration-300 hover:text-[#FFFFFF]">
              Terms
            </Link>
            <Link href="/legal/cookies" className="caption-1 text-[#A1A1AA] transition-colors duration-300 hover:text-[#FFFFFF]">
              Cookies
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
