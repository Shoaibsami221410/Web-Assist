import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { FloatingNav } from "../../../components/floating-nav";

const documents = {
  privacy: {
    title: "Privacy notice",
    sections: [
      {
        heading: "Draft status",
        paragraphs: [
          "This is a product draft, not an approved legal notice. Replace the bracketed fields and obtain qualified privacy and legal review before collecting pilot data.",
          "Controller or business name: {{legal_entity}}. Contact: {{privacy_contact}}. Applicable jurisdictions: {{jurisdictions}}.",
        ],
      },
      {
        heading: "Information the service may process",
        paragraphs: [
          "The service may process organization and website settings, knowledge sources supplied by customers, visitor chat messages, conversation identifiers, human support replies, feedback, and usage events needed to operate the assistant.",
          "Before launch, document which AI, hosting, analytics, and payment providers receive data, where they process it, and how long each category is retained.",
        ],
      },
      {
        heading: "Retention, requests, and safeguards",
        paragraphs: [
          "Retention period: {{retention_period}}. Data access and deletion request process: {{request_process}}. Security and backup controls: {{security_controls}}. These operational details must be completed and verified before publication.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of service",
    sections: [
      {
        heading: "Draft status",
        paragraphs: [
          "This is a product draft, not a binding agreement. It requires review by qualified counsel and completion of the placeholder details before commercial use.",
          "Service provider: {{legal_entity_and_address}}. Effective date: {{effective_date}}. Governing law and venue: {{jurisdiction}}.",
        ],
      },
      {
        heading: "Service and customer responsibilities",
        paragraphs: [
          "Customers are responsible for the websites, source material, and instructions they provide, and for obtaining permissions to process visitor data. AI responses can be incomplete or incorrect; customers should decide where human review is required.",
          "Before launch, define acceptable use, service availability, support commitments, suspension rules, data export and deletion, and customer responsibilities for visitor notices and consent.",
        ],
      },
      {
        heading: "Plans and payment",
        paragraphs: [
          "Displayed plan prices and limits are illustrative. No paid checkout is active. Add final prices, billing cycles, taxes, renewal, cancellation, refund, and payment provider terms only after they are confirmed.",
        ],
      },
    ],
  },
  cookies: {
    title: "Cookie and browser storage notice",
    sections: [
      {
        heading: "Draft status",
        paragraphs: [
          "This is a draft inventory, not a complete consent notice. Confirm it against the deployed workspace and widget, then obtain legal review for each target jurisdiction.",
        ],
      },
      {
        heading: "Current product behavior to verify",
        paragraphs: [
          "The embedded widget stores a visitor identifier and conversation reference in sessionStorage to continue a chat within the browser tab session. Document key names, lifetime, purpose, and any third party scripts before launch.",
          "Workspace authentication cookies and payment provider redirects are inactive in local demo mode. Update this notice when those integrations launch.",
        ],
      },
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(documents).map((document) => ({ document }));
}

export default async function LegalDocumentPage({ params }: { params: Promise<{ document: string }> }) {
  const { document } = await params;
  const content = Object.entries(documents).find(([slug]) => slug === document)?.[1];
  if (!content) notFound();

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF]">
      <FloatingNav />

      <main id="main-content" className="mx-auto max-w-[800px] px-4 pt-32 pb-24">
        <div className="flex flex-wrap items-center gap-6">
          <Link
            href="/"
            className="caption-1 inline-flex items-center gap-2 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300"
          >
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            Back to home
          </Link>
          <Link
            href="/billing"
            className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300"
          >
            Plans and billing
          </Link>
        </div>

        <p className="caption-3 uppercase tracking-wider text-[#FBBF24] mt-6">
          Draft requiring legal review
        </p>
        <h1 className="heading-3 mt-2 text-[#FFFFFF]">{content.title}</h1>

        <div className="mt-8 grid gap-4">
          {content.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded-3xl border border-[#313131] bg-[#181818] p-6"
            >
              <h2 className="heading-6 text-[#FFFFFF]">{section.heading}</h2>
              <div className="mt-3 grid gap-3">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="body-6 text-[#A1A1AA]">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
