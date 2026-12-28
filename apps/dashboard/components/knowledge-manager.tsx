"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  FileText,
  Globe,
  GlobeHemisphereEast,
  LockSimple,
  Plus,
  Question,
  Storefront,
  Trash,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  formatFileSize,
  UPLOAD_ACCEPT_ATTR,
  validateClientUploadFile,
} from "@webassist/validation";

interface DocumentRow {
  id: string;
  title: string | null;
  sourceType: "url" | "pdf" | "docx" | "txt" | "faq";
  sourceUri: string | null;
  status: "queued" | "processing" | "indexed" | "failed" | "stale";
  error: string | null;
  chunkCount: number;
  lastSyncedAt: string | null;
}

type TabId = "crawl" | "profile" | "upload" | "manual";

const tabs: { id: TabId; label: string; Icon: typeof Globe }[] = [
  { id: "crawl", label: "Auto crawl", Icon: GlobeHemisphereEast },
  { id: "profile", label: "Business sheet", Icon: Storefront },
  { id: "upload", label: "Upload file", Icon: UploadSimple },
  { id: "manual", label: "FAQ or URL", Icon: Question },
];

interface KnowledgeFieldErrors {
  crawlUrl?: string;
  profile?: string;
  file?: string;
  question?: string;
  answer?: string;
  url?: string;
  title?: string;
  text?: string;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="caption-5 flex items-center gap-1.5 text-[#F87171]">
      <WarningCircle size={13} weight="fill" aria-hidden="true" className="shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function KnowledgeManager({
  websiteId,
  websiteDomain,
  initialDocuments,
  canCrawl = true,
  canUploadFiles = true,
  maxUrlSources = null,
}: {
  websiteId: string;
  websiteDomain?: string;
  initialDocuments: DocumentRow[];
  canCrawl?: boolean;
  canUploadFiles?: boolean;
  maxUrlSources?: number | null;
}) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [tab, setTab] = useState<TabId>(canCrawl ? "crawl" : "manual");
  const urlSourcesCount = documents.filter((doc) => doc.sourceType === "url").length;

  // Auto crawl state
  const [crawlUrl, setCrawlUrl] = useState(websiteDomain ? `https://${websiteDomain}` : "");
  const [maxPages, setMaxPages] = useState(20);

  // Business profile builder state
  const [aboutBiz, setAboutBiz] = useState("");
  const [deliveryInfo, setDeliveryInfo] = useState("");
  const [paymentInfo, setPaymentInfo] = useState("");
  const [returnInfo, setReturnInfo] = useState("");
  const [hoursAddress, setHoursAddress] = useState("");
  const [contactInfo, setContactInfo] = useState("");

  // File upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadingRef = useRef(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Manual single source state
  const [manualMode, setManualMode] = useState<"faq" | "url" | "txt">("faq");
  const [url, setUrl] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<KnowledgeFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const inProgressCount = documents.filter((d) => d.status === "queued" || d.status === "processing").length;
  const indexedDocs = documents.filter((d) => d.status === "indexed");
  const totalChunks = indexedDocs.reduce((sum, d) => sum + (d.chunkCount || 0), 0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/knowledge?websiteId=${encodeURIComponent(websiteId)}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Source status refresh failed.");
        const result = await response.json();
        if (!active) return;
        setDocuments(result.documents);
        if (
          result.documents.some(
            (document: DocumentRow) => document.status === "queued" || document.status === "processing",
          )
        ) {
          timer = setTimeout(refresh, 2500);
        }
      } catch {
        if (active) timer = setTimeout(refresh, 8000);
      }
    };
    if (inProgressCount > 0) {
      timer = setTimeout(refresh, 2000);
    }
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [websiteId, inProgressCount]);

  function clearFeedback() {
    setError("");
    setMessage("");
    setFieldErrors({});
  }

  function clearFieldError(field: keyof KnowledgeFieldErrors) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  }

  async function handleAutoCrawl(event: React.FormEvent) {
    event.preventDefault();
    clearFeedback();
    let normalized = crawlUrl.trim();
    if (!normalized) {
      setFieldErrors({ crawlUrl: "Enter your website address first." });
      return;
    }
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    try {
      const parsed = new URL(normalized);
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
        throw new Error();
      }
    } catch {
      setFieldErrors({ crawlUrl: "Enter a valid website address such as https://yourstore.com." });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/knowledge/crawl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ websiteId, rootUrl: normalized, maxPages }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Website crawl could not start.");
      if (Array.isArray(result.documents) && result.documents.length > 0) {
        setDocuments((current) => [...result.documents, ...current]);
      }
      const methodNote = result.usedSitemap ? "via sitemap" : "by following site links";
      setMessage(
        result.queuedCount > 0
          ? `Found ${result.discoveredCount} pages ${methodNote}. Indexing ${result.queuedCount} new pages now.`
          : `Found ${result.discoveredCount} pages ${methodNote}. All pages were already added.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Website crawl failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleBusinessProfile(event: React.FormEvent) {
    event.preventDefault();
    clearFeedback();
    const sections: string[] = [];
    if (aboutBiz.trim()) sections.push(`## About our business\n\n${aboutBiz.trim()}`);
    if (deliveryInfo.trim()) sections.push(`## Delivery charges and shipping times\n\n${deliveryInfo.trim()}`);
    if (paymentInfo.trim()) sections.push(`## Payment methods\n\n${paymentInfo.trim()}`);
    if (returnInfo.trim()) sections.push(`## Returns, exchanges, and refunds\n\n${returnInfo.trim()}`);
    if (hoursAddress.trim()) sections.push(`## Opening hours and location\n\n${hoursAddress.trim()}`);
    if (contactInfo.trim()) sections.push(`## Customer support contact\n\n${contactInfo.trim()}`);

    if (!sections.length) {
      setFieldErrors({ profile: "Fill in at least one section so your assistant has business facts to learn." });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "txt",
          websiteId,
          title: `Business Profile (${new Date().toLocaleDateString("en", { month: "short", day: "numeric" })})`,
          text: `# Business Knowledge Sheet\n\n${sections.join("\n\n")}`,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Business profile could not be saved.");
      setDocuments((current) => [result.document, ...current]);
      setAboutBiz("");
      setDeliveryInfo("");
      setPaymentInfo("");
      setReturnInfo("");
      setHoursAddress("");
      setContactInfo("");
      setMessage("Business sheet queued. Your assistant is learning these policies now.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Business profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(event: React.FormEvent) {
    event.preventDefault();
    if (saving || uploadingRef.current) return;
    clearFeedback();
    const fileError = validateClientUploadFile(selectedFile);
    if (fileError || !selectedFile) {
      setFieldErrors({ file: fileError ?? "Choose a PDF, DOCX, CSV, TXT, Markdown, HTML, or JSON file first." });
      return;
    }

    uploadingRef.current = true;
    setSaving(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.set("websiteId", websiteId);
      formData.set("file", selectedFile);

      const result = await new Promise<{ document: DocumentRow; error?: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/knowledge/upload");
        xhr.upload.onprogress = (progressEvent) => {
          if (progressEvent.lengthComputable && progressEvent.total > 0) {
            const pct = Math.min(95, Math.round((progressEvent.loaded / progressEvent.total) * 95));
            setUploadProgress(pct);
          }
        };
        xhr.onload = () => {
          setUploadProgress(100);
          let payload: { document?: DocumentRow; error?: string } = {};
          try {
            payload = JSON.parse(xhr.responseText || "{}");
          } catch {
            // Non-JSON error response
          }
          if (xhr.status >= 200 && xhr.status < 300 && payload.document) {
            resolve({ document: payload.document });
          } else {
            reject(new Error(payload.error ?? "File upload failed."));
          }
        };
        xhr.onerror = () => reject(new Error("Network connection interrupted during file upload."));
        xhr.send(formData);
      });

      setDocuments((current) => [result.document, ...current]);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMessage("Document validated, uploaded, and queued for indexing.");
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : "File upload failed.";
      setFieldErrors({ file: msg });
    } finally {
      uploadingRef.current = false;
      setSaving(false);
      setUploadProgress(null);
    }
  }

  async function handleManualAdd(event: React.FormEvent) {
    event.preventDefault();
    clearFeedback();
    const nextErrors: KnowledgeFieldErrors = {};
    if (manualMode === "url") {
      if (!url.trim()) {
        nextErrors.url = "Enter a page URL to index.";
      } else {
        try {
          const parsed = new URL(url.trim());
          if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
            throw new Error();
          }
        } catch {
          nextErrors.url = "Enter a full URL starting with https://.";
        }
      }
    } else if (manualMode === "faq") {
      if (!question.trim()) {
        nextErrors.question = "Enter a customer question.";
      } else if (question.trim().length < 3) {
        nextErrors.question = "Write at least 3 characters for the question.";
      }
      if (!answer.trim()) {
        nextErrors.answer = "Enter the answer your assistant should give.";
      }
    } else {
      if (!title.trim()) {
        nextErrors.title = "Enter a short title for this content.";
      }
      if (!text.trim()) {
        nextErrors.text = "Paste the guide, pricing, or policy text.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    const body =
      manualMode === "url"
        ? { sourceType: "url", websiteId, url: url.trim() }
        : manualMode === "faq"
          ? { sourceType: "faq", websiteId, question: question.trim(), answer: answer.trim() }
          : { sourceType: "txt", websiteId, title: title.trim(), text: text.trim() };

    try {
      const response = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Source could not be added.");
      setDocuments((current) => [result.document, ...current]);
      setUrl("");
      setQuestion("");
      setAnswer("");
      setTitle("");
      setText("");
      setMessage("Source queued. Indexing is in progress.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Source could not be added.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResync(documentId: string) {
    clearFeedback();
    setBusyDocId(documentId);
    try {
      const response = await fetch(`/api/knowledge/${encodeURIComponent(documentId)}/sync`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Sync could not start.");
      if (result.document) {
        setDocuments((current) => current.map((d) => (d.id === documentId ? result.document : d)));
      }
      setMessage("Reindexing started for the selected source.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sync failed.");
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDelete(documentId: string) {
    clearFeedback();
    setBusyDocId(documentId);
    try {
      const response = await fetch(`/api/knowledge/${encodeURIComponent(documentId)}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Source could not be removed.");
      setDocuments((current) => current.filter((d) => d.id !== documentId));
      setMessage("Source removed from your assistant knowledge base.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Delete failed.");
    } finally {
      setBusyDocId(null);
    }
  }

  return (
    <section id="knowledge" aria-labelledby="knowledge-heading" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Knowledge training hub</p>
          <h2 id="knowledge-heading" className="heading-5 mt-2 text-[#FFFFFF]">
            Train your assistant in minutes
          </h2>
          <p className="body-6 mt-1 text-[#A1A1AA]">
            Scan your entire website automatically, fill out a quick business sheet, or upload a CSV product catalog.
            No database credentials required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="caption-4 font-mono rounded-lg border border-[#313131] bg-[#181818] px-3 py-2 text-[#34D399]">
            {indexedDocs.length} indexed
          </span>
          <span className="caption-4 font-mono rounded-lg border border-[#313131] bg-[#181818] px-3 py-2 text-[#FFFFFF]">
            {totalChunks} chunks ready
          </span>
          {inProgressCount > 0 ? (
            <span className="caption-4 font-mono rounded-lg border border-[#E8C547]/40 bg-[#131209] px-3 py-2 text-[#E8C547]">
              {inProgressCount} indexing
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[400px_minmax(0,1fr)] items-start">
        {/* Left: 4-tab training card */}
        <div className="rounded-3xl border border-[#313131] bg-[#181818] p-6 grid gap-4">
          <div
            role="tablist"
            aria-label="Knowledge training method"
            className="grid grid-cols-2 gap-1 rounded-xl border border-[#313131] bg-[#1F1F1F] p-1"
          >
            {tabs.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(id);
                    clearFeedback();
                  }}
                  className={`button-xsm flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                    active
                      ? "bg-[#E8C547] text-[#000000]"
                      : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                  }`}
                >
                  <Icon size={14} weight={active ? "fill" : "regular"} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Full-site Auto Crawler */}
          {tab === "crawl" ? (
            !canCrawl ? (
              <div className="rounded-2xl border border-[#E8C547]/40 bg-[#131209] p-5 grid gap-3">
                <div className="flex items-center gap-2 text-[#E8C547]">
                  <LockSimple size={18} weight="bold" aria-hidden="true" />
                  <span className="caption-3 uppercase tracking-wider">Starter plan feature</span>
                </div>
                <p className="title-3 text-[#FFFFFF]">Multi-page website crawling</p>
                <p className="caption-2 text-[#A1A1AA]">
                  Automatically discover and index up to 50 pages from your sitemap and internal links. Available on the
                  Starter plan and above.
                </p>
                <Link href="/billing" className="btn-primary button-sm w-full mt-1">
                  Upgrade to Starter
                </Link>
              </div>
            ) : (
            <form onSubmit={handleAutoCrawl} noValidate className="grid gap-4">
              <p className="caption-2 text-[#A1A1AA]">
                Enter your homepage address. We read your sitemap and internal links automatically to learn your
                pages, policies, and services in one scan.
              </p>

              <div className="grid gap-2">
                <label htmlFor="crawl-url" className="caption-4 text-[#A1A1AA]">
                  Website URL
                </label>
                <input
                  id="crawl-url"
                  type="url"
                  required
                  value={crawlUrl}
                  onChange={(event) => {
                    setCrawlUrl(event.target.value);
                    clearFieldError("crawlUrl");
                  }}
                  placeholder="https://yourstore.com"
                  aria-invalid={Boolean(fieldErrors.crawlUrl)}
                  aria-describedby={fieldErrors.crawlUrl ? "crawl-url-error" : undefined}
                  className="field-input body-6"
                />
                <FieldError id="crawl-url-error" message={fieldErrors.crawlUrl} />
              </div>

              <div className="grid gap-2">
                <label htmlFor="crawl-limit" className="caption-4 text-[#A1A1AA]">
                  Maximum pages to scan
                </label>
                <select
                  id="crawl-limit"
                  value={maxPages}
                  onChange={(event) => setMaxPages(Number(event.target.value))}
                  className="field-input body-6"
                >
                  <option value={10} className="bg-[#181818]">Up to 10 pages (fastest)</option>
                  <option value={20} className="bg-[#181818]">Up to 20 pages (recommended)</option>
                  <option value={35} className="bg-[#181818]">Up to 35 pages</option>
                  <option value={50} className="bg-[#181818]">Up to 50 pages (full site)</option>
                </select>
              </div>

              <button type="submit" disabled={saving} className="btn-primary button-sm w-full">
                <GlobeHemisphereEast size={16} weight="bold" aria-hidden="true" />
                {saving ? "Discovering pages" : "Scan entire website"}
              </button>
            </form>
            )
          ) : null}

          {/* TAB 2: 2-Minute Guided Business Profile Sheet */}
          {tab === "profile" ? (
            <form onSubmit={handleBusinessProfile} noValidate className="grid gap-3">
              <p className="caption-2 text-[#A1A1AA]">
                Fill in the core facts customers ask most often in Bangla or English. Leave any section blank if it
                does not apply.
              </p>

              <div className="grid gap-1.5">
                <label htmlFor="bp-about" className="caption-4 text-[#A1A1AA]">
                  What your business sells or offers
                </label>
                <textarea
                  id="bp-about"
                  rows={2}
                  value={aboutBiz}
                  onChange={(event) => {
                    setAboutBiz(event.target.value);
                    clearFieldError("profile");
                  }}
                  placeholder="Example: Men and women cotton panjabi, sarees, and festive wear in sizes S to XL."
                  className="field-input body-6 resize-y"
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="bp-delivery" className="caption-4 text-[#A1A1AA]">
                  Delivery charges and shipping times
                </label>
                <textarea
                  id="bp-delivery"
                  rows={2}
                  value={deliveryInfo}
                  onChange={(event) => {
                    setDeliveryInfo(event.target.value);
                    clearFieldError("profile");
                  }}
                  placeholder="Example: Inside Dhaka 60 taka (1 to 2 days). Outside Dhaka 120 taka (3 to 5 days)."
                  className="field-input body-6 resize-y"
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="bp-payment" className="caption-4 text-[#A1A1AA]">
                  Payment methods
                </label>
                <input
                  id="bp-payment"
                  type="text"
                  value={paymentInfo}
                  onChange={(event) => {
                    setPaymentInfo(event.target.value);
                    clearFieldError("profile");
                  }}
                  placeholder="Cash on delivery, bKash, Nagad, Visa and Mastercard"
                  className="field-input body-6"
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="bp-returns" className="caption-4 text-[#A1A1AA]">
                  Return and exchange policy
                </label>
                <input
                  id="bp-returns"
                  type="text"
                  value={returnInfo}
                  onChange={(event) => {
                    setReturnInfo(event.target.value);
                    clearFieldError("profile");
                  }}
                  placeholder="Unused items with tags can be exchanged within 7 days"
                  className="field-input body-6"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <label htmlFor="bp-hours" className="caption-4 text-[#A1A1AA]">
                    Hours and location
                  </label>
                  <input
                    id="bp-hours"
                    type="text"
                    value={hoursAddress}
                    onChange={(event) => {
                      setHoursAddress(event.target.value);
                      clearFieldError("profile");
                    }}
                    placeholder="Daily 10am to 8pm, Banani Dhaka"
                    className="field-input body-6"
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="bp-contact" className="caption-4 text-[#A1A1AA]">
                    Support WhatsApp or phone
                  </label>
                  <input
                    id="bp-contact"
                    type="text"
                    value={contactInfo}
                    onChange={(event) => {
                      setContactInfo(event.target.value);
                      clearFieldError("profile");
                    }}
                    placeholder="+880 1700 000000"
                    className="field-input body-6"
                  />
                </div>
              </div>

              <FieldError id="profile-error" message={fieldErrors.profile} />

              <button type="submit" disabled={saving} className="btn-primary button-sm w-full mt-1">
                <Storefront size={16} weight="bold" aria-hidden="true" />
                {saving ? "Indexing sheet" : "Index business sheet"}
              </button>
            </form>
          ) : null}

          {/* TAB 3: Upload File (PDF, DOCX, CSV, TXT, MD, HTML, JSON) */}
          {tab === "upload" ? (
            !canUploadFiles ? (
              <div className="rounded-2xl border border-[#E8C547]/40 bg-[#131209] p-5 grid gap-3">
                <div className="flex items-center gap-2 text-[#E8C547]">
                  <LockSimple size={18} weight="bold" aria-hidden="true" />
                  <span className="caption-3 uppercase tracking-wider">Starter plan feature</span>
                </div>
                <p className="title-3 text-[#FFFFFF]">File &amp; document uploads</p>
                <p className="caption-2 text-[#A1A1AA]">
                  Upload PDF brochures, Word guides, CSV catalogs, Markdown, TXT, HTML, and JSON documents directly
                  into your knowledge base. Available on the Starter plan and above.
                </p>
                <Link href="/billing" className="btn-primary button-sm w-full mt-1">
                  Upgrade to Starter
                </Link>
              </div>
            ) : (
            <form onSubmit={handleFileUpload} noValidate className="grid gap-4">
              <div className="grid gap-2">
                <p className="caption-2 text-[#A1A1AA]">
                  Upload your policies, brochures, or product catalogs. Every file is scanned for format integrity
                  before indexing.
                </p>
                <div className="flex flex-wrap gap-1.5" aria-label="Supported file types and maximum sizes">
                  <span className="caption-5 font-mono rounded-md border border-[#313131] bg-[#1F1F1F] px-2 py-0.5 text-[#E4E4E7]">
                    PDF · DOCX ≤ 20 MB
                  </span>
                  <span className="caption-5 font-mono rounded-md border border-[#313131] bg-[#1F1F1F] px-2 py-0.5 text-[#E4E4E7]">
                    CSV ≤ 10 MB
                  </span>
                  <span className="caption-5 font-mono rounded-md border border-[#313131] bg-[#1F1F1F] px-2 py-0.5 text-[#E4E4E7]">
                    TXT · MD · HTML · JSON ≤ 5 MB
                  </span>
                </div>
              </div>

              <div className="grid gap-2">
                <label
                  htmlFor="knowledge-file"
                  className={`flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-[#1F1F1F] p-6 text-center transition-colors duration-300 ${
                    saving ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                  } ${
                    fieldErrors.file
                      ? "border-[#F87171]"
                      : "border-[#52525b] hover:border-[#E8C547]"
                  }`}
                >
                  <UploadSimple size={24} weight="regular" aria-hidden="true" className="text-[#E8C547]" />
                  <span className="title-4 text-[#FFFFFF] break-all">
                    {selectedFile ? selectedFile.name : "Choose a PDF, DOCX, CSV, TXT, MD, HTML, or JSON file"}
                  </span>
                  <span className="caption-5 text-[#A1A1AA]">
                    {selectedFile
                      ? `${formatFileSize(selectedFile.size)} ready to upload`
                      : "PDF & Word guides up to 20 MB · CSV catalogs up to 10 MB"}
                  </span>
                  <input
                    ref={fileInputRef}
                    id="knowledge-file"
                    type="file"
                    disabled={saving}
                    accept={UPLOAD_ACCEPT_ATTR}
                    aria-invalid={Boolean(fieldErrors.file)}
                    aria-describedby={fieldErrors.file ? "knowledge-file-error" : undefined}
                    onChange={(event) => {
                      const nextFile = event.target.files?.[0] ?? null;
                      clearFeedback();
                      if (!nextFile) {
                        setSelectedFile(null);
                        return;
                      }
                      const fileError = validateClientUploadFile(nextFile);
                      if (fileError) {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                        setFieldErrors({ file: fileError });
                        return;
                      }
                      setSelectedFile(nextFile);
                    }}
                    className="sr-only"
                  />
                </label>
                <FieldError id="knowledge-file-error" message={fieldErrors.file} />
              </div>

              {uploadProgress !== null ? (
                <div className="grid gap-1.5" aria-live="polite">
                  <div className="flex items-center justify-between caption-5 text-[#A1A1AA]">
                    <span>{uploadProgress < 95 ? "Uploading document" : "Extracting and verifying content"}</span>
                    <span className="font-mono text-[#E8C547]">{uploadProgress}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={uploadProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[#272727]"
                  >
                    <div
                      className="h-full bg-[#E8C547] transition-[width] duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : null}

              <button type="submit" disabled={saving} className="btn-primary button-sm w-full">
                <UploadSimple size={16} weight="bold" aria-hidden="true" />
                {saving ? "Uploading and verifying" : "Upload and train"}
              </button>
            </form>
            )
          ) : null}

          {/* TAB 4: Single FAQ, URL, or Text */}
          {tab === "manual" ? (
            <form onSubmit={handleManualAdd} noValidate className="grid gap-4">
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#313131] bg-[#1F1F1F] p-1">
                {(
                  [
                    { id: "faq", label: "FAQ" },
                    { id: "url", label: "Single URL" },
                    { id: "txt", label: "Raw text" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setManualMode(item.id);
                      clearFeedback();
                    }}
                    className={`button-xsm rounded-lg py-1.5 transition-colors duration-300 ${
                      manualMode === item.id
                        ? "bg-[#272727] text-[#E8C547]"
                        : "text-[#A1A1AA] hover:text-[#FFFFFF]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {manualMode === "url" && maxUrlSources !== null ? (
                <p className="caption-4 text-[#A1A1AA] flex items-center justify-between gap-2">
                  <span>
                    URL sources used: <span className="font-mono text-[#FFFFFF]">{urlSourcesCount} / {maxUrlSources}</span>
                  </span>
                  {urlSourcesCount >= maxUrlSources ? (
                    <Link href="/billing" className="text-[#E8C547] hover:text-[#FFFFFF] underline underline-offset-2">
                      Upgrade for unlimited
                    </Link>
                  ) : null}
                </p>
              ) : null}

              {manualMode === "faq" ? (
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <label htmlFor="faq-question" className="caption-4 text-[#A1A1AA]">
                      Question
                    </label>
                    <input
                      id="faq-question"
                      required
                      value={question}
                      onChange={(event) => {
                        setQuestion(event.target.value);
                        clearFieldError("question");
                      }}
                      placeholder="Do you deliver outside Dhaka?"
                      aria-invalid={Boolean(fieldErrors.question)}
                      aria-describedby={fieldErrors.question ? "faq-question-error" : undefined}
                      className="field-input body-6"
                    />
                    <FieldError id="faq-question-error" message={fieldErrors.question} />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="faq-answer" className="caption-4 text-[#A1A1AA]">
                      Answer
                    </label>
                    <textarea
                      id="faq-answer"
                      required
                      rows={4}
                      value={answer}
                      onChange={(event) => {
                        setAnswer(event.target.value);
                        clearFieldError("answer");
                      }}
                      placeholder="Write the exact answer visitors should receive."
                      aria-invalid={Boolean(fieldErrors.answer)}
                      aria-describedby={fieldErrors.answer ? "faq-answer-error" : undefined}
                      className="field-input body-6 resize-y"
                    />
                    <FieldError id="faq-answer-error" message={fieldErrors.answer} />
                  </div>
                </div>
              ) : null}

              {manualMode === "url" ? (
                <div className="grid gap-2">
                  <label htmlFor="source-url" className="caption-4 text-[#A1A1AA]">
                    Specific page URL
                  </label>
                  <input
                    id="source-url"
                    type="url"
                    required
                    value={url}
                    onChange={(event) => {
                      setUrl(event.target.value);
                      clearFieldError("url");
                    }}
                    placeholder="https://shop.example.com/delivery"
                    aria-invalid={Boolean(fieldErrors.url)}
                    aria-describedby={fieldErrors.url ? "source-url-error" : undefined}
                    className="field-input body-6"
                  />
                  <FieldError id="source-url-error" message={fieldErrors.url} />
                </div>
              ) : null}

              {manualMode === "txt" ? (
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <label htmlFor="text-title" className="caption-4 text-[#A1A1AA]">
                      Title
                    </label>
                    <input
                      id="text-title"
                      required
                      value={title}
                      onChange={(event) => {
                        setTitle(event.target.value);
                        clearFieldError("title");
                      }}
                      placeholder="Pricing and packages"
                      aria-invalid={Boolean(fieldErrors.title)}
                      aria-describedby={fieldErrors.title ? "text-title-error" : undefined}
                      className="field-input body-6"
                    />
                    <FieldError id="text-title-error" message={fieldErrors.title} />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="source-text" className="caption-4 text-[#A1A1AA]">
                      Content
                    </label>
                    <textarea
                      id="source-text"
                      required
                      rows={5}
                      value={text}
                      onChange={(event) => {
                        setText(event.target.value);
                        clearFieldError("text");
                      }}
                      placeholder="Paste any guide, pricing sheet, or policy text."
                      aria-invalid={Boolean(fieldErrors.text)}
                      aria-describedby={fieldErrors.text ? "source-text-error" : undefined}
                      className="field-input body-6 resize-y"
                    />
                    <FieldError id="source-text-error" message={fieldErrors.text} />
                  </div>
                </div>
              ) : null}

              <button type="submit" disabled={saving} className="btn-primary button-sm w-full">
                <Plus size={14} weight="bold" aria-hidden="true" />
                {saving ? "Adding source" : "Add source"}
              </button>
            </form>
          ) : null}

          {message ? (
            <p className="caption-4 text-[#34D399]" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="caption-4 text-[#F87171]" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        {/* Right: Indexed sources ledger with Resync + Delete */}
        <div className="rounded-3xl border border-[#313131] bg-[#181818] p-4 sm:p-6">
          {documents.length ? (
            <ul className="grid gap-3 list-none p-0 m-0 max-h-[600px] overflow-y-auto" aria-label="Knowledge sources">
              {documents.map((document) => {
                const TypeIcon =
                  document.sourceType === "url"
                    ? Globe
                    : document.sourceType === "faq"
                      ? Question
                      : FileText;
                const StatusIcon =
                  document.status === "indexed"
                    ? CheckCircle
                    : document.status === "failed"
                      ? WarningCircle
                      : Clock;
                const statusColor =
                  document.status === "indexed"
                    ? "text-[#34D399]"
                    : document.status === "failed"
                      ? "text-[#F87171]"
                      : "text-[#E8C547]";
                const isBusy = busyDocId === document.id;
                return (
                  <li
                    key={document.id}
                    className="rounded-2xl border border-[#313131] bg-[#1F1F1F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#E8C547]">
                        <TypeIcon size={16} weight="regular" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="title-4 text-[#FFFFFF] truncate">
                          {document.title ?? "Untitled source"}
                        </p>
                        <p className="caption-5 text-[#A1A1AA] truncate">
                          {document.sourceUri ?? document.sourceType.toUpperCase()}
                        </p>
                        {document.error ? (
                          <p className="caption-5 mt-1 text-[#F87171]">{document.error}</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border border-[#313131] bg-[#181818] px-2 py-1 caption-4 capitalize ${statusColor}`}
                      >
                        <StatusIcon size={14} weight="fill" aria-hidden="true" />
                        {document.status}
                      </span>
                      <span className="caption-4 font-mono text-[#A1A1AA]">
                        {document.chunkCount} {document.chunkCount === 1 ? "chunk" : "chunks"}
                      </span>
                      <time className="caption-5 text-[#71717a] hidden md:inline">
                        {document.lastSyncedAt
                          ? new Date(document.lastSyncedAt).toLocaleDateString("en", {
                              month: "short",
                              day: "numeric",
                              timeZone: "UTC",
                            })
                          : "Pending"}
                      </time>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResync(document.id)}
                        title="Reindex source"
                        aria-label={`Reindex ${document.title ?? "source"}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#A1A1AA] transition-colors duration-300 hover:border-[#E8C547] hover:text-[#FFFFFF]"
                      >
                        <ArrowsClockwise size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(document.id)}
                        title="Delete source"
                        aria-label={`Delete ${document.title ?? "source"}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#A1A1AA] transition-colors duration-300 hover:border-[#F87171] hover:text-[#F87171]"
                      >
                        <Trash size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-2xl border border-[#313131] bg-[#1F1F1F] p-8 text-center">
              <p className="title-2 text-[#FFFFFF]">No knowledge sources yet</p>
              <p className="body-6 mt-2 text-[#A1A1AA]">
                Run Auto crawl on your website URL or fill out the 2 minute Business sheet on the left so your
                assistant learns everything immediately.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
