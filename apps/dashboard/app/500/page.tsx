import type { Metadata } from "next";
import { ServerError500 } from "../../components/server-error-500";

export const metadata: Metadata = {
  title: "500 | Internal Server Error",
  robots: { index: false, follow: false },
};

export default function ServerErrorPreviewPage() {
  return <ServerError500 />;
}
