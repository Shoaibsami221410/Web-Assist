"use client";

import { useEffect, useState } from "react";
import type { ConversationStatus, Message, MessageRole } from "@webassist/types";
import {
  ArrowCounterClockwise,
  ChatsCircle,
  CheckCircle,
  PaperPlaneRight,
  UserSwitch,
  WarningCircle,
} from "@phosphor-icons/react";

export interface InboxConversation {
  id: string;
  websiteId: string;
  status: ConversationStatus;
  language: string | null;
  createdAt: string;
  lastMessageAt: string;
  messageCount: number;
  preview: string;
}

interface InboxMessage {
  id: string;
  role: MessageRole;
  content: string;
  sources: Message["sources"];
  confidence: number | null;
  createdAt: string;
}

interface Thread {
  conversation: Pick<InboxConversation, "id" | "websiteId" | "status" | "language" | "createdAt" | "lastMessageAt">;
  messages: InboxMessage[];
}

const filters: { value: ConversationStatus | "all"; label: string }[] = [
  { value: "waiting_human", label: "Needs reply" },
  { value: "human", label: "In progress" },
  { value: "all", label: "All" },
  { value: "closed", label: "Closed" },
];

const statusLabel = (status: ConversationStatus) => {
  if (status === "waiting_human") return "Waiting for team";
  if (status === "human") return "Team active";
  if (status === "closed") return "Resolved";
  return "AI handled";
};

const statusColor = (status: ConversationStatus) => {
  if (status === "waiting_human") return "text-[#FBBF24]";
  if (status === "human") return "text-[#34D399]";
  return "text-[#A1A1AA]";
};

export function ConversationInbox({ initialConversations }: { initialConversations: InboxConversation[] }) {
  const [conversations, setConversations] = useState(initialConversations);
  const [filter, setFilter] = useState<ConversationStatus | "all">("waiting_human");
  const [selectedId, setSelectedId] = useState(
    initialConversations.find((conversation) => conversation.status === "waiting_human")?.id ??
      initialConversations[0]?.id ??
      "",
  );
  const [thread, setThread] = useState<Thread | null>(null);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ status: filter, limit: "100" });
    fetch(`/api/conversations?${query}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Conversations could not be loaded.");
        if (!active) return;
        const next: InboxConversation[] = result.conversations;
        setConversations(next);
        setSelectedId((current) =>
          next.some((conversation) => conversation.id === current) ? current : (next[0]?.id ?? ""),
        );
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : "Conversations could not be loaded.");
      });
    return () => {
      active = false;
    };
  }, [filter]);

  useEffect(() => {
    if (!selectedId) {
      setThread(null);
      return;
    }

    let active = true;
    setLoadingThread(true);
    setThread(null);
    fetch(`/api/conversations/${encodeURIComponent(selectedId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result: Thread | { error: string } = await response.json();
        if ("error" in result) throw new Error(result.error);
        if (!response.ok) throw new Error("Conversation thread could not be loaded.");
        if (active) setThread(result);
      })
      .catch((caught) => {
        if (active)
          setError(caught instanceof Error ? caught.message : "Conversation thread could not be loaded.");
      })
      .finally(() => {
        if (active) setLoadingThread(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function changeStatus(status: ConversationStatus) {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selectedId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Conversation status update failed.");
      setThread((current) =>
        current ? { ...current, conversation: { ...current.conversation, status } } : current,
      );
      if (filter !== "all" && status !== filter) setFilter(status);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Conversation status update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    if (!reply.trim()) {
      setReplyError("Write a reply before sending.");
      return;
    }
    setBusy(true);
    setReplyError("");
    setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selectedId)}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: reply.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Reply failed to send. Try again.");
      setThread((current) =>
        current
          ? {
              ...current,
              conversation: { ...current.conversation, status: "human" },
              messages: [...current.messages, result.message],
            }
          : current,
      );
      setReply("");
      setFilter("human");
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === selectedId
            ? { ...conversation, status: "human", preview: result.message.content }
            : conversation,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Reply failed to send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="conversations" aria-labelledby="inbox-heading" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Visitor support</p>
          <h2 id="inbox-heading" className="heading-5 mt-2 text-[#FFFFFF]">
            Conversation inbox
          </h2>
        </div>

        {/* Filter bar — outer rounded-xl (12px) p-1 -> buttons rounded-lg (8px) */}
        <div
          role="group"
          aria-label="Filter conversations"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#313131] bg-[#181818] p-1"
        >
          {filters.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={`button-xsm rounded-lg px-3 py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                  active
                    ? "bg-[#E8C547] text-[#000000]"
                    : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Thread list card */}
        <div
          aria-label="Conversations"
          className="rounded-3xl border border-[#313131] bg-[#181818] p-3 flex flex-col gap-2 max-h-[560px] overflow-y-auto"
        >
          {conversations.length ? (
            conversations.map((conversation) => {
              const selected = selectedId === conversation.id;
              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conversation.id);
                    setReplyError("");
                  }}
                  aria-current={selected ? "true" : undefined}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                    selected
                      ? "border-[#E8C547] bg-[#272727]"
                      : "border-[#313131] bg-[#1F1F1F] hover:bg-[#272727]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`caption-4 ${statusColor(conversation.status)}`}>
                      {statusLabel(conversation.status)}
                    </span>
                    <span className="caption-5 font-mono text-[#71717a]">
                      {conversation.messageCount} msg
                    </span>
                  </div>
                  <p className="title-4 mt-2 text-[#FFFFFF] line-clamp-2">
                    {conversation.preview || "New visitor"}
                  </p>
                  <p className="caption-5 mt-2 text-[#A1A1AA]">
                    {conversation.language ?? "Auto language"} ·{" "}
                    {new Date(conversation.lastMessageAt).toLocaleDateString("en", {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}
                  </p>
                </button>
              );
            })
          ) : (
            <div className="rounded-2xl border border-[#313131] bg-[#1F1F1F] p-6 text-center">
              <ChatsCircle size={24} weight="regular" aria-hidden="true" className="mx-auto text-[#71717a]" />
              <p className="title-4 mt-3 text-[#FFFFFF]">No conversations here</p>
              <p className="caption-2 mt-1 text-[#A1A1AA]">
                Switch filter or preview the widget to start a visitor thread.
              </p>
            </div>
          )}
        </div>

        {/* Active thread detail card */}
        <div className="rounded-3xl border border-[#313131] bg-[#181818] p-4 sm:p-6 flex flex-col justify-between min-h-[480px]">
          {loadingThread ? (
            /* B9 Layout shaped skeleton loader, never a circular spinner */
            <div className="grid gap-4" aria-busy="true" aria-label="Loading conversation">
              <div className="flex items-center justify-between gap-4">
                <div className="skeleton-block h-6 w-48" />
                <div className="skeleton-block h-8 w-24" />
              </div>
              <div className="grid gap-3 pt-4">
                <div className="skeleton-block h-16 w-3/4 justify-self-end" />
                <div className="skeleton-block h-20 w-4/5" />
                <div className="skeleton-block h-12 w-2/3 justify-self-end" />
              </div>
            </div>
          ) : thread ? (
            <>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#313131] pb-4">
                <div>
                  <p className="caption-4 text-[#A1A1AA]">Visitor thread</p>
                  <p className="title-3 text-[#FFFFFF]">
                    {thread.conversation.language ?? "Auto language"} ·{" "}
                    <span className={statusColor(thread.conversation.status)}>
                      {statusLabel(thread.conversation.status)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {thread.conversation.status === "waiting_human" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => changeStatus("human")}
                      className="btn-primary button-xsm"
                    >
                      <UserSwitch size={14} weight="bold" aria-hidden="true" />
                      Take over
                    </button>
                  ) : null}
                  {thread.conversation.status === "human" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => changeStatus("closed")}
                      className="btn-secondary button-xsm"
                    >
                      <CheckCircle size={14} weight="regular" aria-hidden="true" />
                      Resolve
                    </button>
                  ) : null}
                  {thread.conversation.status === "closed" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => changeStatus("waiting_human")}
                      className="btn-secondary button-xsm"
                    >
                      <ArrowCounterClockwise size={14} weight="regular" aria-hidden="true" />
                      Reopen
                    </button>
                  ) : null}
                </div>
              </header>

              <div
                aria-live="polite"
                className="flex flex-1 flex-col gap-3 py-4 max-h-[360px] overflow-y-auto"
              >
                {thread.messages.length ? (
                  thread.messages.map((message) => {
                    const isVisitor = message.role === "visitor";
                    const isAgent = message.role === "agent";
                    return (
                      <article
                        key={message.id}
                        className={`max-w-[88%] rounded-2xl p-3 ${
                          isVisitor
                            ? "self-end border border-[#FFFFFF] bg-[#FFFFFF] text-[#000000]"
                            : isAgent
                              ? "self-start border border-[#34D399]/50 bg-[#1F1F1F] text-[#FFFFFF]"
                              : "self-start border border-[#313131] bg-[#1F1F1F] text-[#E4E4E7]"
                        }`}
                      >
                        <p className={`caption-5 ${isVisitor ? "text-[#52525B]" : isAgent ? "text-[#34D399]" : "text-[#E8C547]"}`}>
                          {isAgent ? "Your team" : isVisitor ? "Visitor" : "AI assistant"} ·{" "}
                          {new Date(message.createdAt).toLocaleTimeString("en", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                        <p className="body-6 mt-1 whitespace-pre-wrap break-words">{message.content}</p>
                        {message.confidence !== null && message.role === "assistant" ? (
                          <p className="caption-5 mt-2 font-mono text-[#A1A1AA]">
                            {Math.round(message.confidence * 100)}% evidence match
                          </p>
                        ) : null}
                        {message.sources.length > 0 ? (
                          <p className="caption-5 mt-1 text-[#A1A1AA]">
                            Sources: {message.sources.map((source) => source.title).join(", ")}
                          </p>
                        ) : null}
                      </article>
                    );
                  })
                ) : (
                  <p className="body-6 text-[#A1A1AA]">No messages in this thread yet.</p>
                )}
              </div>

              {thread.conversation.status !== "closed" ? (
                <form onSubmit={sendReply} noValidate className="grid gap-3 border-t border-[#313131] pt-4">
                  <label htmlFor="agent-reply" className="caption-4 text-[#A1A1AA]">
                    Reply as your team (does not consume AI message allowance)
                  </label>
                  <div className="grid gap-2">
                    <textarea
                      id="agent-reply"
                      required
                      rows={3}
                      maxLength={4000}
                      value={reply}
                      onChange={(event) => {
                        setReply(event.target.value);
                        if (replyError) setReplyError("");
                      }}
                      placeholder="Write a helpful reply for this visitor"
                      aria-invalid={Boolean(replyError)}
                      aria-describedby={replyError ? "agent-reply-error" : undefined}
                      className="field-input body-6 resize-y"
                    />
                    {replyError ? (
                      <p id="agent-reply-error" role="alert" className="caption-5 flex items-center gap-1.5 text-[#F87171]">
                        <WarningCircle size={13} weight="fill" aria-hidden="true" className="shrink-0" />
                        <span>{replyError}</span>
                      </p>
                    ) : null}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-primary button-sm"
                    >
                      <PaperPlaneRight size={14} weight="bold" aria-hidden="true" />
                      {busy ? "Sending" : "Send reply"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="caption-2 border-t border-[#313131] pt-4 text-[#A1A1AA]">
                  This conversation is resolved. Reopen it to send another team reply.
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center p-6">
              <ChatsCircle size={28} weight="regular" aria-hidden="true" className="text-[#71717a]" />
              <p className="title-3 mt-3 text-[#FFFFFF]">Select a conversation</p>
              <p className="body-6 mt-1 text-[#A1A1AA]">
                Choose a visitor thread from the list to inspect citations or send a human reply.
              </p>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <p className="caption-4 text-[#F87171]" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
