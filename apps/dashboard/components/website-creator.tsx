"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Code, Copy, Globe, Play, Plus } from "@phosphor-icons/react";

const domainPattern = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function WebsiteCreator({
  initialSites,
  businessName,
  previewEnabled = false,
}: {
  initialSites: { id: string; domain: string; publicKey: string }[];
  businessName: string;
  previewEnabled?: boolean;
}) {
  const router = useRouter();
  const [sites, setSites] = useState(initialSites);
  const [domain, setDomain] = useState("");
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appOrigin, setAppOrigin] = useState("https://your-webassist-app.example");
  const [previewError, setPreviewError] = useState("");

  useEffect(() => setAppOrigin(window.location.origin), []);

  async function copySnippet(publicKey: string) {
    const snippet = `<script src="${window.location.origin}/widget.js" data-website-key="${publicKey}" defer></script>`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
      } else {
        const area = document.createElement("textarea");
        area.value = snippet;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (!ok) throw new Error("Clipboard access is blocked in this browser.");
      }
      setCopiedKey(publicKey);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === publicKey ? null : current));
      }, 2400);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? `Copy failed. ${caught.message}`
          : "Copy failed. Copy the code block manually.",
      );
    }
  }

  function previewWidget(publicKey: string) {
    setPreviewError("");
    const mountedWidgets = Array.from(document.querySelectorAll<HTMLElement>("[data-webassist-widget]"));
    const existing = mountedWidgets.find((widget) => widget.dataset.webassistWidget === publicKey);
    if (existing) {
      const panel = existing.shadowRoot?.querySelector<HTMLElement>(".panel");
      if (panel?.hidden) existing.shadowRoot?.querySelector<HTMLButtonElement>(".launcher")?.click();
      return;
    }

    mountedWidgets.forEach((widget) => widget.remove());
    const script = document.createElement("script");
    script.src = `${window.location.origin}/widget.js?v=${Date.now()}`;
    script.dataset.websiteKey = publicKey;
    script.onload = () => {
      Array.from(document.querySelectorAll<HTMLElement>("[data-webassist-widget]"))
        .find((widget) => widget.dataset.webassistWidget === publicKey)
        ?.shadowRoot?.querySelector<HTMLButtonElement>(".launcher")
        ?.click();
    };
    script.onerror = () =>
      setPreviewError("Widget preview failed to load. Confirm the local dashboard server is running.");
    document.body.append(script);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!cleaned) {
      setError("Enter your website domain such as shop.example.com.");
      return;
    }
    if (!domainPattern.test(cleaned)) {
      setError("Enter a full domain name with an extension, for example shop.example.com (no spaces or paths).");
      return;
    }
    setSaving(true);
    setError("");
    setStatusMessage("");
    fetch("/api/websites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ domain: cleaned, businessName }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Website could not be registered.");
        setSites((current) => [
          ...current,
          { id: body.website.id, domain: body.website.domain, publicKey: body.website.publicKey },
        ]);
        setDomain("");
        setStatusMessage(`Website ${body.website.domain} added.`);
        router.refresh();
      })
      .catch((caught) =>
        setError(caught instanceof Error ? caught.message : "Website could not be registered."),
      )
      .finally(() => setSaving(false));
  }

  return (
    <section id="websites" aria-labelledby="websites-heading" className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-end">
        <div>
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Websites and widget</p>
          <h2 id="websites-heading" className="heading-5 mt-2 text-[#FFFFFF]">
            Connect your website
          </h2>
          <p className="body-6 mt-2 text-[#A1A1AA]">
            Register a domain to generate a public key and embed snippet locked to your site origin.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="grid gap-2">
          <label htmlFor="domain" className="caption-4 text-[#A1A1AA]">
            Website domain
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="domain"
              name="domain"
              type="text"
              autoComplete="off"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "domain-error" : undefined}
              value={domain}
              onChange={(event) => {
                setDomain(event.target.value);
                if (error) setError("");
              }}
              placeholder="shop.example.com"
              required
              className="field-input body-6 min-w-0 flex-1"
            />
            <button type="submit" disabled={saving} className="btn-primary button-sm shrink-0">
              <Plus size={14} weight="bold" aria-hidden="true" />
              {saving ? "Adding" : "Add website"}
            </button>
          </div>
          {error ? (
            <p id="domain-error" className="caption-4 text-[#F87171]" role="alert">
              {error}
            </p>
          ) : null}
          {statusMessage ? (
            <p className="caption-4 text-[#34D399]" role="status">
              {statusMessage}
            </p>
          ) : null}
        </form>
      </div>

      {sites.length ? (
        <ul className="mt-6 grid gap-3 list-none p-0 m-0">
          {sites.map((site) => {
            const snippet = `<script src="${appOrigin}/widget.js" data-website-key="${site.publicKey}" defer></script>`;
            const isCopied = copiedKey === site.publicKey;
            return (
              <li
                key={site.id}
                className="rounded-2xl border border-[#313131] bg-[#1F1F1F] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#E8C547]">
                      <Globe size={16} weight="regular" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="title-3 text-[#FFFFFF] truncate">{site.domain}</p>
                      <p className="caption-5 font-mono text-[#A1A1AA] truncate">{site.publicKey}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copySnippet(site.publicKey)}
                      className="btn-secondary button-xsm"
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} weight="bold" aria-hidden="true" className="text-[#34D399]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} weight="regular" aria-hidden="true" />
                          Copy snippet
                        </>
                      )}
                    </button>
                    {previewEnabled ? (
                      <button
                        type="button"
                        onClick={() => previewWidget(site.publicKey)}
                        className="btn-primary button-xsm"
                      >
                        <Play size={12} weight="fill" aria-hidden="true" />
                        Preview widget
                      </button>
                    ) : null}
                  </div>
                </div>

                <details className="mt-4">
                  <summary className="inline-flex items-center gap-2 caption-3 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300">
                    <Code size={14} weight="regular" aria-hidden="true" />
                    Install instructions
                  </summary>
                  <div className="mt-3 rounded-lg border border-[#313131] bg-[#181818] p-3">
                    <p className="caption-2 text-[#A1A1AA]">
                      Paste this tag before the closing body tag. The website key is a public identifier; origin checks
                      and rate limits apply on every request.
                    </p>
                    <pre className="mt-3 mb-0 overflow-x-auto rounded-lg border border-[#313131] bg-[#000000] p-3 font-mono caption-5 text-[#E4E4E7]">
                      <code>{snippet}</code>
                    </pre>
                    <p className="caption-5 mt-3 text-[#71717a]">
                      With a strict Content Security Policy, allow this host in script and connect rules and include
                      your page nonce on the script tag.
                    </p>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-6 rounded-2xl border border-[#313131] bg-[#1F1F1F] p-6 text-center">
          <p className="title-3 text-[#FFFFFF]">No websites registered yet</p>
          <p className="body-6 mt-1 text-[#A1A1AA]">
            Add your store domain above to unlock knowledge sources and your embeddable widget snippet.
          </p>
        </div>
      )}

      {previewError ? (
        <p className="caption-4 mt-3 text-[#F87171]" role="alert">
          {previewError}
        </p>
      ) : null}
    </section>
  );
}
