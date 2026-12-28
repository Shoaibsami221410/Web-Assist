import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";

export const metadata: Metadata = {
  title: "Error Pages",
  robots: { index: false, follow: false },
};

const ERROR_PAGES = [
  {
    code: "401",
    title: "Unauthorized",
    description: "Pixel padlock scene with sign in prompt for expired or missing sessions.",
    href: "/errors/401",
    color: "#D97706",
  },
  {
    code: "403",
    title: "Access Denied",
    description: "Pixel shield barrier for restricted workspace or permission errors.",
    href: "/errors/403",
    color: "#DC2626",
  },
  {
    code: "404",
    title: "Page Not Found",
    description: "Animated caveman unplugging and chewing the cable with X ray zap.",
    href: "/does-not-exist",
    color: "#39AC31",
  },
  {
    code: "429",
    title: "Too Many Requests",
    description: "Pixel hourglass with live 30 second rate limit cooldown timer.",
    href: "/errors/429",
    color: "#EA580C",
  },
  {
    code: "500",
    title: "Internal Server Error",
    description: "Interactive pixel art T Rex dinosaur with click and Space jump.",
    href: "/500",
    color: "#EE2424",
  },
  {
    code: "503",
    title: "Service Unavailable",
    description: "Blinking pixel server rack with live /api/health status check.",
    href: "/errors/503",
    color: "#2563EB",
  },
];

export default function ErrorsGalleryPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] text-[#FFFFFF] px-4 py-16">
      <div className="mx-auto max-w-[960px]">
        <Link
          href="/"
          className="caption-1 inline-flex items-center gap-2 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Back to home
        </Link>

        <p className="caption-3 uppercase tracking-wider text-[#E8C547] mt-6">System states</p>
        <h1 className="heading-3 mt-2 text-[#FFFFFF]">All error pages</h1>
        <p className="body-6 mt-2 text-[#A1A1AA] max-w-[600px]">
          Preview every HTTP error state configured for WebAssist AI. Each page is lightweight, interactive, and
          accessible.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ERROR_PAGES.map((item) => (
            <Link
              key={item.code}
              href={item.href}
              className="group rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4 transition-colors duration-300 hover:border-[#E8C547] hover:bg-[#1F1F1F]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-[22px] font-semibold"
                    style={{ color: item.color }}
                  >
                    {item.code}
                  </span>
                  <ArrowUpRight
                    size={18}
                    aria-hidden="true"
                    className="text-[#A1A1AA] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FFFFFF]"
                  />
                </div>
                <h2 className="title-3 mt-3 text-[#FFFFFF]">{item.title}</h2>
                <p className="caption-2 mt-2 text-[#A1A1AA]">{item.description}</p>
              </div>
              <span className="caption-4 font-mono text-[#71717A] group-hover:text-[#E8C547] transition-colors">
                Preview {item.href}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
