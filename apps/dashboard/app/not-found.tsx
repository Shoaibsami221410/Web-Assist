import type { Metadata } from "next";
import { Arvo } from "next/font/google";
import Link from "next/link";
import { Caveman404Scene } from "../components/caveman-404-scene";

const arvo = Arvo({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "404 | Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main
      id="main-content"
      className={`${arvo.className} min-h-screen bg-[#FFFFFF] px-4 py-12 flex flex-col items-center justify-center text-center`}
    >
      <section className="w-full max-w-[640px] flex flex-col items-center">
        {/* Giant 404 numeral positioned behind the caveman's leap height */}
        <h1
          aria-label="Error 404"
          className="relative z-10 -mb-20 sm:-mb-24 text-[64px] sm:text-[84px] font-normal leading-none tracking-tight text-[#2E3436] select-none"
        >
          404
        </h1>

        {/* Animated caveman + cable + stone scene */}
        <div className="relative z-0 w-full">
          <Caveman404Scene />
        </div>

        {/* Heading, subtitle & signature green Go to Home button */}
        <div className="mt-6 flex flex-col items-center">
          <h2 className="text-[28px] sm:text-[34px] font-normal leading-tight text-[#2E3436]">
            Look like you&apos;re lost
          </h2>
          <p className="mt-2 text-[15px] sm:text-[16px] text-[#4A4A4A] font-sans">
            The page you are looking for is not available.
          </p>

          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center bg-[#39AC31] px-6 py-3 text-[15px] font-normal text-[#FFFFFF] transition-colors duration-200 hover:bg-[#2F9328] active:scale-[0.98]"
          >
            Go to Home
          </Link>
        </div>
      </section>
    </main>
  );
}
