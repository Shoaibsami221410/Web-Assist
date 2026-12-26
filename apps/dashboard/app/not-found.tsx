import Link from "next/link";
import { ArrowLeft, Compass } from "@phosphor-icons/react/dist/ssr";

export default function NotFound() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] px-4 py-24 flex items-center justify-center">
      <section className="w-full max-w-[480px] rounded-3xl border border-[#313131] bg-[#181818] p-6 text-center">
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-[#313131] bg-[#1F1F1F]">
          <Compass size={24} weight="regular" aria-hidden="true" className="text-[#FFFFFF]" />
        </div>
        <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Error 404</p>
        <h1 className="heading-4 mt-2 text-[#FFFFFF]">Page not found</h1>
        <p className="body-6 mt-3 text-[#A1A1AA]">
          The page you requested does not exist or has moved. Return to the main site or open your workspace.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="btn-primary button-sm">
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            Return home
          </Link>
          <Link href="/dashboard" className="btn-secondary button-sm">
            Open workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
