import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PixelErrorPage, type PixelErrorCode } from "../../../components/pixel-error-page";

const VALID_CODES: Record<PixelErrorCode, string> = {
  "401": "401 | Unauthorized",
  "403": "403 | Access Denied",
  "429": "429 | Too Many Requests",
  "503": "503 | Service Unavailable",
};

export function generateStaticParams() {
  return Object.keys(VALID_CODES).map((code) => ({ code }));
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const title = VALID_CODES[code as PixelErrorCode];
  if (!title) return { title: "404 | Page not found" };
  return {
    title,
    robots: { index: false, follow: false },
  };
}

export default async function ErrorCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!(code in VALID_CODES)) notFound();
  return <PixelErrorPage code={code as PixelErrorCode} />;
}
