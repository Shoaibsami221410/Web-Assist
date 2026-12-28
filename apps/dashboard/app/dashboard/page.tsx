import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createStore } from "@webassist/database";
import { clusterQuestions, PLANS, startOfBillingPeriod } from "@webassist/core";
import {
  ArrowLeft,
  ArrowRight,
  ChatsCircle,
} from "@phosphor-icons/react/dist/ssr";
import { getDashboardSession } from "../../lib/session";
import { enqueuePendingLocalDocuments } from "../../lib/knowledge-queue";
import { DashboardNav } from "../../components/dashboard-nav";
import { WebsiteCreator } from "../../components/website-creator";
import { WidgetCustomizer } from "../../components/widget-customizer";
import { KnowledgeManager } from "../../components/knowledge-manager";
import { TeachMoment } from "../../components/teach-moment";
import { ConversationInbox } from "../../components/conversation-inbox";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workspace",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const session = await getDashboardSession();
  if (!session) redirect("/login");
  const store = createStore();
  const since = new Date(Date.now() - 7 * 86_400_000);
  const [
    organization,
    websites,
    unanswered,
    conversations,
    documents,
    evidence,
    dailyConversations,
    conversationMetrics,
    monthlyUsage,
    visitorQuestions,
  ] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.listWebsites(session.organizationId),
    store.listUnanswered(session.organizationId, { limit: 100 }),
    store.listConversations(session.organizationId, { limit: 100 }),
    store.listDocuments(session.organizationId),
    store.dailyMessageCounts(session.organizationId, 7),
    store.dailyConversationCounts(session.organizationId, 7),
    store.conversationMetrics(session.organizationId, since),
    store.countBillableMessages(session.organizationId, startOfBillingPeriod()),
    store.listVisitorQuestions(session.organizationId, since, 100),
  ]);
  const [unansweredClusters, topTopics] = await Promise.all([
    clusterQuestions(unanswered),
    clusterQuestions(
      visitorQuestions.filter(
        ({ question }) => !/^(yes|yeah|ok|okay|sure|thanks|thank you)\b/i.test(question.trim()),
      ),
    ),
  ]);
  await enqueuePendingLocalDocuments(store, session.organizationId);

  const answered = evidence.reduce((sum, day) => sum + day.messages - day.fallbacks, 0);
  const total = evidence.reduce((sum, day) => sum + day.messages, 0);
  const coverage = total ? Math.round((answered / total) * 100) : 0;
  const plan = PLANS[organization?.planId ?? "free"];
  const weeklyHandovers = conversationMetrics.handovers;
  const handoverRate = conversationMetrics.conversations
    ? Math.round((weeklyHandovers / conversationMetrics.conversations) * 100)
    : 0;
  const topTopic = topTopics[0];
  const weakestGap = unansweredClusters[0];
  const activeWebsiteId = websites[0]?.id ?? null;
  const unansweredWebsiteById = new Map(unanswered.map((item) => [item.id, item.websiteId]));
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );
  const maxConversations = Math.max(1, ...dailyConversations.map((day) => day.conversations));
  const maxMessages = Math.max(1, ...evidence.map((day) => day.messages));
  const maxTopicCount = Math.max(1, ...topTopics.slice(0, 5).map((topic) => topic.count));

  // SVG ring geometry (no CSS background gradient per B4)
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - coverage / 100);

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF]">
      <DashboardNav
        organizationName={organization?.name ?? "Your organization"}
        planName={plan.name}
        monthlyUsage={monthlyUsage}
        monthlyLimit={plan.aiMessagesPerMonth}
        unansweredCount={unanswered.length}
      />

      <main id="main-content" className="mx-auto max-w-[1240px] px-4 pt-10 pb-24 grid gap-12">
        {/* Greeting & top controls */}
        <section id="overview" aria-labelledby="workspace-greeting" className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="caption-3 uppercase tracking-wider text-[#E8C547]">{today}</p>
            <h1 id="workspace-greeting" className="heading-3 mt-2 text-[#FFFFFF]">
              {greeting}{session.displayName ? `, ${session.displayName}` : ""}.
            </h1>
            {session.email ? (
              <p className="caption-2 mt-1 text-[#A1A1AA]">
                Signed in as <span className="font-mono text-[#E4E4E7]">{session.email}</span> · {organization?.name}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="#conversations" className="btn-primary button-sm">
              <ChatsCircle size={16} weight="bold" aria-hidden="true" />
              Open inbox
              <span className="font-mono caption-4 rounded-md bg-[#000000]/15 px-2 py-0.5 text-[#000000]">
                {conversations.length}
              </span>
            </Link>
            <Link href="/" className="btn-secondary button-sm">
              <ArrowLeft size={16} weight="regular" aria-hidden="true" />
              Landing page
            </Link>
          </div>
        </section>

        {/* Knowledge Health + Weekly Volume */}
        <section aria-label="Knowledge health" className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
          <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col sm:flex-row items-start sm:items-center gap-6">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 128 128" className="h-32 w-32 -rotate-90" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="#272727"
                  strokeWidth="10"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="#E8C547"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="heading-5 font-mono text-[#FFFFFF]">{coverage}%</span>
                <span className="caption-5 text-[#E8C547]">evidence</span>
              </div>
            </div>

            <div className="min-w-0">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Knowledge health</p>
              <h2 className="heading-5 mt-2 text-[#FFFFFF]">
                Your assistant answered from evidence this week.
              </h2>
              <p className="body-6 mt-2 text-[#A1A1AA]">
                {weakestGap
                  ? `Most frequent gap: “${weakestGap.question}”`
                  : "All recent visitor questions were answered from your knowledge base."}
              </p>
              <Link
                href="#teach"
                className="button-sm mt-4 inline-flex items-center gap-2 text-[#E8C547] hover:text-[#FFFFFF] transition-colors duration-300"
              >
                Review weak topics
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Last seven days</p>
              <p className="heading-1 font-mono mt-3 text-[#FFFFFF]">{conversationMetrics.conversations}</p>
              <p className="title-2 mt-1 text-[#FFFFFF]">conversations</p>
            </div>
            <p className="caption-2 text-[#E8C547]">
              {weeklyHandovers} requested a human reply
            </p>
          </article>
        </section>

        {/* Teach Moment queue */}
        <section id="teach" aria-labelledby="teach-heading" className="grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#FBBF24]">Needs your attention</p>
              <h2 id="teach-heading" className="heading-5 mt-2 text-[#FFFFFF]">
                Teach your assistant
              </h2>
            </div>
            <span className="caption-1 font-mono text-[#FBBF24]">
              {unanswered.length} unanswered {unanswered.length === 1 ? "question" : "questions"}
            </span>
          </div>

          {unansweredClusters.length ? (
            <div className="grid gap-4 md:grid-cols-3">
              {unansweredClusters.slice(0, 3).map((cluster) => {
                const clusterWebsiteId = unansweredWebsiteById.get(cluster.id) ?? activeWebsiteId;
                if (!clusterWebsiteId) return null;
                return (
                  <TeachMoment
                    key={cluster.id}
                    unansweredIds={cluster.ids}
                    question={cluster.question}
                    count={cluster.count}
                    websiteId={clusterWebsiteId}
                  />
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
              <p className="title-3 text-[#FFFFFF]">No unanswered questions right now</p>
              <p className="body-6 mt-1 text-[#A1A1AA]">
                Whenever your assistant encounters a missing fact, grouped topics will appear here.
              </p>
            </div>
          )}
        </section>

        {/* Conversation Inbox */}
        <ConversationInbox
          initialConversations={conversations.map((conversation) => ({
            id: conversation.id,
            websiteId: conversation.websiteId,
            status: conversation.status,
            language: conversation.language,
            createdAt: conversation.createdAt,
            lastMessageAt: conversation.lastMessageAt,
            messageCount: conversation.messageCount,
            preview: conversation.preview,
          }))}
        />

        {/* Assistant & Widget Customization Studio */}
        {websites.length > 0 ? (
          <WidgetCustomizer
            websites={websites.map((w) => ({
              id: w.id,
              domain: w.domain,
              publicKey: w.publicKey,
              settings: w.settings,
            }))}
            previewEnabled={process.env.NODE_ENV !== "production"}
          />
        ) : (
          <section id="customize" className="rounded-3xl border border-[#E8C547]/40 bg-[#131209] p-6">
            <p className="caption-3 uppercase tracking-wider text-[#E8C547]">First step</p>
            <h2 className="heading-5 mt-2 text-[#FFFFFF]">Add your website to customize your assistant</h2>
            <p className="body-6 mt-2 text-[#A1A1AA]">
              Register your store or company domain below to set your assistant name, icon, colors, theme, and
              embeddable script tag.
            </p>
          </section>
        )}

        {/* Website Creator + Widget Install & Preview */}
        <WebsiteCreator
          initialSites={websites.map((w) => ({ id: w.id, domain: w.domain, publicKey: w.publicKey }))}
          businessName={organization?.name ?? "Your business"}
          previewEnabled={process.env.NODE_ENV !== "production"}
        />

        {/* Knowledge Manager */}
        {activeWebsiteId ? (
          <KnowledgeManager
            websiteId={activeWebsiteId}
            websiteDomain={websites[0]?.domain}
            canCrawl={plan.entitlements.websiteCrawling}
            canUploadFiles={plan.entitlements.fileUpload}
            maxUrlSources={plan.maxUrlSourcesPerWebsite}
            initialDocuments={documents.map((document) => ({
              id: document.id,
              title: document.title,
              sourceType: document.sourceType,
              sourceUri: document.sourceUri,
              status: document.status,
              error: document.error,
              chunkCount: document.chunkCount,
              lastSyncedAt: document.lastSyncedAt,
            }))}
          />
        ) : (
          <section id="knowledge" className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
            <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Knowledge base</p>
            <h2 className="heading-5 mt-2 text-[#FFFFFF]">Add a website first</h2>
            <p className="body-6 mt-2 text-[#A1A1AA]">
              Register your website above before adding URLs, FAQs, or policies to your knowledge base.
            </p>
          </section>
        )}

        {/* Support Analytics */}
        <section id="analytics" aria-labelledby="analytics-heading" className="grid gap-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Last seven days</p>
              <h2 id="analytics-heading" className="heading-5 mt-2 text-[#FFFFFF]">
                Support analytics
              </h2>
            </div>
            {!plan.entitlements.advancedAnalytics ? (
              <Link href="/billing" className="btn-primary button-sm">
                Unlock on Growth plan
              </Link>
            ) : null}
          </div>

          {!plan.entitlements.advancedAnalytics ? (
            <div className="rounded-3xl border border-[#E8C547]/40 bg-[#131209] p-6 grid gap-3">
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Growth plan feature</p>
              <h3 className="title-2 text-[#FFFFFF]">See conversation trends, top visitor topics, and handover rates</h3>
              <p className="body-6 text-[#A1A1AA] max-w-[640px]">
                Upgrade to the Growth plan to unlock 7-day support analytics, answered-versus-fallback ratios, top
                customer topics, and human handover reporting.
              </p>
              <div>
                <Link href="/billing" className="btn-primary button-sm inline-flex">
                  View Growth plan
                </Link>
              </div>
            </div>
          ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {/* Chart 1: Conversations over time */}
            <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
              <div>
                <h3 className="title-2 text-[#FFFFFF]">Conversations over time</h3>
                <div
                  role="img"
                  aria-label="Daily conversations over the last seven days"
                  className="mt-4 grid grid-cols-7 gap-2 h-32 items-end border-b border-[#313131] pb-2"
                >
                  {dailyConversations.map((day) => {
                    const heightPct = Math.max(4, Math.round((day.conversations / maxConversations) * 100));
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${day.conversations} conversations`}
                        className="flex h-full flex-col justify-end items-center gap-2"
                      >
                        <div className="w-full max-w-[28px] flex-1 flex items-end">
                          <div className="w-full rounded-t bg-[#E8C547]" style={{ height: `${heightPct}%` }} />
                        </div>
                        <span className="caption-5 font-mono text-[#A1A1AA]">
                          {new Date(`${day.date}T12:00:00`).toLocaleDateString("en", { weekday: "short" })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="caption-2 text-[#A1A1AA]">
                  {conversationMetrics.conversations} conversations this week.
                </p>
                <Link href="#conversations" className="caption-3 text-[#E8C547] hover:text-[#FFFFFF]">
                  Review inbox
                </Link>
              </div>
            </article>

            {/* Chart 2: Answered vs fallback */}
            <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
              <div>
                <h3 className="title-2 text-[#FFFFFF]">Answered versus fallback</h3>
                <div
                  role="img"
                  aria-label="Daily AI replies grounded in evidence versus fallback replies"
                  className="mt-4 grid grid-cols-7 gap-2 h-32 items-end border-b border-[#313131] pb-2"
                >
                  {evidence.map((day) => {
                    const answeredCount = Math.max(0, day.messages - day.fallbacks);
                    const ansPct = Math.round((answeredCount / maxMessages) * 100);
                    const fbPct = Math.round((day.fallbacks / maxMessages) * 100);
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${answeredCount} answered, ${day.fallbacks} fallback`}
                        className="flex h-full flex-col justify-end items-center gap-2"
                      >
                        <div className="w-full max-w-[28px] flex-1 flex flex-col justify-end">
                          <div className="w-full rounded-t bg-[#FBBF24]" style={{ height: `${fbPct}%` }} />
                          <div className="w-full bg-[#34D399]" style={{ height: `${ansPct}%` }} />
                        </div>
                        <span className="caption-5 font-mono text-[#A1A1AA]">
                          {new Date(`${day.date}T12:00:00`).toLocaleDateString("en", { weekday: "short" })}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-4 caption-4 text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#34D399]" aria-hidden="true" />
                    Answered {answered}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#FBBF24]" aria-hidden="true" />
                    Fallback {total - answered}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="caption-2 text-[#A1A1AA]">{coverage}% used evidence this week.</p>
                <Link href="#teach" className="caption-3 text-[#FFFFFF] hover:opacity-80">
                  Teach missing answers
                </Link>
              </div>
            </article>

            {/* Chart 3: Top visitor topics */}
            <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
              <div>
                <h3 className="title-2 text-[#FFFFFF]">Top visitor topics</h3>
                {topTopics.length ? (
                  <ol className="mt-4 grid gap-3 list-none p-0 m-0">
                    {topTopics.slice(0, 5).map((topic) => (
                      <li key={topic.id} className="grid grid-cols-[minmax(0,1fr)_80px_32px] items-center gap-3">
                        <span title={topic.question} className="caption-2 text-[#E4E4E7] truncate">
                          {topic.question}
                        </span>
                        <div className="h-2 overflow-hidden rounded-full bg-[#272727]">
                          <div
                            className="h-full rounded-full bg-[#FFFFFF]"
                            style={{ width: `${Math.round((topic.count / maxTopicCount) * 100)}%` }}
                          />
                        </div>
                        <span className="caption-4 font-mono text-right text-[#E8C547]">{topic.count}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="body-6 mt-4 text-[#A1A1AA]">No visitor questions recorded this week.</p>
                )}
              </div>
              <p className="caption-2 text-[#A1A1AA]">
                {topTopic
                  ? `Most asked: “${topTopic.question}” (${topTopic.count}).`
                  : "New topics appear as visitors ask questions."}
              </p>
            </article>

            {/* Chart 4: Human handover rate */}
            <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
              <div>
                <h3 className="title-2 text-[#FFFFFF]">Human handover rate</h3>
                <p className="heading-2 font-mono mt-4 text-[#E8C547]">{handoverRate}%</p>
                <p className="body-6 mt-2 text-[#A1A1AA]">
                  {weeklyHandovers} of {conversationMetrics.conversations} conversations requested a team member.
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#313131] pt-4">
                <p className="caption-2 text-[#A1A1AA]">
                  {conversationMetrics.activeHandovers} active handovers waiting for reply.
                </p>
                <Link href="#conversations" className="caption-3 text-[#E8C547] hover:text-[#FFFFFF]">
                  Open inbox
                </Link>
              </div>
            </article>
          </div>
          )}
        </section>
      </main>
    </div>
  );
}
