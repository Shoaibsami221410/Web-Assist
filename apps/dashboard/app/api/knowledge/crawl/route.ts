import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createStore } from "@webassist/database";
import { discoverSiteUrls, hasPlanFeature } from "@webassist/core";
import { enqueueKnowledgeDocument } from "../../../../lib/knowledge-queue";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";

const crawlSchema = z.object({
  websiteId: z.string().uuid(),
  rootUrl: z.string().trim().url().max(2000),
  maxPages: z.number().int().min(1).max(50).default(20),
});

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`knowledge:crawl:${session.userId}`, 5))) {
    return NextResponse.json({ error: "Too many crawl requests. Wait a minute and try again." }, { status: 429 });
  }

  const parsed = crawlSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid website URL such as https://yourstore.com." }, { status: 400 });
  }

  const store = createStore();
  const [organization, website] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.getWebsite(session.organizationId, parsed.data.websiteId),
  ]);
  if (!hasPlanFeature(organization?.planId, "websiteCrawling")) {
    return NextResponse.json(
      {
        error: "Multi-page website crawling is available on the Starter plan and above.",
        code: "PLAN_UPGRADE_REQUIRED",
        requiredPlan: "starter",
      },
      { status: 403 },
    );
  }
  if (!website) {
    return NextResponse.json({ error: "Website not found" }, { status: 404 });
  }

  let discovery;
  try {
    discovery = await discoverSiteUrls(parsed.data.rootUrl, { maxPages: parsed.data.maxPages });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not reach that website URL." },
      { status: 400 },
    );
  }

  const existingDocs = await store.listDocuments(session.organizationId, website.id);
  const existingUris = new Set(existingDocs.map((doc) => doc.sourceUri).filter(Boolean));

  const created = [];
  let skippedCount = 0;

  for (const url of discovery.urls) {
    if (existingUris.has(url)) {
      skippedCount += 1;
      continue;
    }
    try {
      const doc = await store.createDocument(session.organizationId, {
        websiteId: website.id,
        title: url,
        sourceType: "url",
        sourceUri: url,
        rawText: null,
      });
      await enqueueKnowledgeDocument(store, session.organizationId, doc.id);
      created.push(doc);
      existingUris.add(url);
    } catch {
      skippedCount += 1;
    }
  }

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "knowledge.crawl_started",
    resource: website.id,
    metadata: {
      rootUrl: discovery.rootUrl,
      discoveredCount: discovery.urls.length,
      queuedCount: created.length,
      usedSitemap: discovery.usedSitemap,
    },
  });

  return NextResponse.json(
    {
      discoveredCount: discovery.urls.length,
      queuedCount: created.length,
      skippedCount,
      usedSitemap: discovery.usedSitemap,
      documents: created,
    },
    { status: 202 },
  );
}
