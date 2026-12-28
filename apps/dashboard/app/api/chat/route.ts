import { NextRequest, NextResponse } from "next/server";
import { createStore, PlanLimitError } from "@webassist/database";
import { configFromEnv, runGroundedChat, verifySession, PLANS, startOfBillingPeriod } from "@webassist/core";
import { chatRequestSchema } from "@webassist/validation";
import { getWidgetOriginAccess, isWidgetOriginAllowed, widgetCorsHeaders } from "../../../lib/widget-cors";
import { takeRateLimit } from "../../../lib/rate-limit";
import { parseJsonBody } from "../../../lib/http";

export async function OPTIONS(request: NextRequest) {
  const access = await getWidgetOriginAccess(
    request.nextUrl.searchParams.get("key"),
    request.headers.get("origin"),
  );
  if (!access) return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  return new NextResponse(null, { status: 204, headers: access.headers });
}

export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = chatRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    const access = await getWidgetOriginAccess(
      request.nextUrl.searchParams.get("key"),
      request.headers.get("origin"),
    );
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.flatten() },
      { status: 400, headers: access?.headers },
    );
  }

  const store = createStore();
  const website = await store.getWebsiteByPublicKey(parsed.data.websiteKey);
  if (!website) return NextResponse.json({ error: "Unknown website" }, { status: 404 });

  const origin = request.headers.get("origin");
  if (!isWidgetOriginAllowed(website, origin)) {
    return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  }
  const corsHeaders = widgetCorsHeaders(origin);

  const config = configFromEnv();
  const session = verifySession(parsed.data.sessionToken, config.sessionSecret);
  if (!session || session.wid !== website.id || session.oid !== website.organizationId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!await takeRateLimit(`chat:${ip}:${website.id}:${session.vid}`, config.chatRatePerMinute)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: corsHeaders });
  }

  if (parsed.data.conversationId) {
    const conversation = await store.getConversation(website.organizationId, parsed.data.conversationId);
    if (!conversation || conversation.websiteId !== website.id || conversation.visitorId !== session.vid) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404, headers: corsHeaders });
    }
  }

  const organization = await store.getOrganization(website.organizationId);
  if (!organization || organization.status !== "active") {
    return NextResponse.json({ error: "Organization is not active" }, { status: 403, headers: corsHeaders });
  }
  const abortController = new AbortController();
  const onRequestAbort = () => abortController.abort();
  request.signal.addEventListener("abort", onRequestAbort, { once: true });

  const encoder = new TextEncoder();
  const queuedFrames: Uint8Array[] = [];
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
  let streamClosed = false;
  let started = false;

  const pushFrame = (event: string, data: unknown) => {
    if (streamClosed) return;
    const frame = encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    if (streamController) {
      try {
        streamController.enqueue(frame);
      } catch {
        streamClosed = true;
      }
    } else {
      queuedFrames.push(frame);
    }
  };

  const closeStream = () => {
    if (streamClosed) return;
    streamClosed = true;
    request.signal.removeEventListener("abort", onRequestAbort);
    if (streamController) {
      try {
        streamController.close();
      } catch {
        // Stream already closed or cancelled by client.
      }
    }
  };

  let resolveReady!: () => void;
  let rejectReady!: (error: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const runPromise = runGroundedChat(store, {
    organizationId: website.organizationId,
    website,
    visitorId: session.vid,
    conversationId: parsed.data.conversationId,
    question: parsed.data.message,
    minSimilarity: config.minSimilarity,
    retrievalLimit: config.retrievalLimit,
    monthlyMessageLimit: PLANS[organization.planId].aiMessagesPerMonth,
    billingPeriodStart: startOfBillingPeriod(),
    signal: abortController.signal,
    onStart: ({ conversationId, sources }) => {
      started = true;
      pushFrame("message_start", { conversationId });
      pushFrame("sources", {
        sources: sources.map(source => ({
          id: source.id,
          title: source.source,
          url: source.source,
        })),
      });
      resolveReady();
    },
    onDelta: text => {
      pushFrame("delta", { text });
    },
  });

  runPromise
    .then(result => {
      if (!started) {
        started = true;
        pushFrame("message_start", { conversationId: result.conversationId, messageId: result.assistantMessage?.id });
        pushFrame("sources", {
          sources: result.sources.map(source => ({
            id: source.id,
            title: source.source,
            url: source.source,
          })),
        });
        if (result.answer) pushFrame("delta", { text: result.answer });
        resolveReady();
      }
      if (!abortController.signal.aborted) {
        if (result.handover) pushFrame("handover_offered", { enabled: true });
        pushFrame("message_end", {
          messageId: result.assistantMessage?.id,
          fallback: result.fallback,
          handover: result.handover,
        });
      }
      closeStream();
    })
    .catch(error => {
      if (!started) {
        request.signal.removeEventListener("abort", onRequestAbort);
        rejectReady(error);
        return;
      }
      const message = error instanceof Error ? error.message : "Could not answer";
      pushFrame("error", {
        code: "provider_error",
        message: config.isProduction ? "Could not answer right now. Please try again." : message,
      });
      closeStream();
    });

  try {
    await ready;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
        for (const frame of queuedFrames.splice(0)) {
          try {
            controller.enqueue(frame);
          } catch {
            streamClosed = true;
            break;
          }
        }
        if (streamClosed) {
          try {
            controller.close();
          } catch {
            // Already closed.
          }
        }
      },
      cancel() {
        streamClosed = true;
        abortController.abort();
        request.signal.removeEventListener("abort", onRequestAbort);
      },
    });

    return new NextResponse(stream, {
      headers: {
        ...corsHeaders,
        "content-type": "text/event-stream",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(
        { error: "This website has reached its monthly AI message limit", code: error.code },
        { status: 402, headers: corsHeaders },
      );
    }
    const message = error instanceof Error ? error.message : "Could not answer";
    return NextResponse.json(
      { error: "Could not answer", ...(config.isProduction ? {} : { detail: message }) },
      { status: 500, headers: corsHeaders },
    );
  }
}
