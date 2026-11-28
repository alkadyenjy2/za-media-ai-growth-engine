import { v } from "convex/values";
import { httpAction, internalMutation } from "./_generated/server";
import { anyApi } from "convex/server";

const MAX_PUBLIC_LEAD_BODY_BYTES = 8 * 1024;
const MAX_PUBLIC_LEAD_REQUESTS_PER_MINUTE = 60;
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";
const emailOk = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
const ALLOWED_PUBLIC_LEAD_ORIGINS = new Set([
  "https://za-media-ai-growth-engine.pages.dev",
]);

function leadCorsHeaders(origin: string) {
  const headers = new Headers({ Vary: "Origin" });
  if (ALLOWED_PUBLIC_LEAD_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

function leadJsonResponse(body: unknown, status: number, origin: string) {
  return Response.json(body, { status, headers: leadCorsHeaders(origin) });
}

function isValidLeadPayload(body: any) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const fullName = clean(body.full_name);
  const email = clean(body.email);
  const phone = body.phone === undefined || body.phone === null || body.phone === "" ||
    (typeof body.phone === "string" && body.phone.trim().length <= 80);
  const company = body.company === undefined || body.company === null || body.company === "" ||
    (typeof body.company === "string" && body.company.trim().length <= 160);
  return fullName.length > 0 && fullName.length <= 120 &&
    email.length > 0 && email.length <= 254 && emailOk(email) && phone && company;
}

async function readBoundedBody(request: Request): Promise<string | null> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PUBLIC_LEAD_BODY_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_PUBLIC_LEAD_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  return body + decoder.decode();
}

export const consumeRateLimit = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    const windowKey = String(minute);
    const existing = await ctx.db.query("public_lead_rate_limits")
      .withIndex("by_window", (q) => q.eq("window_key", windowKey))
      .unique();

    if (existing) {
      if (existing.count >= MAX_PUBLIC_LEAD_REQUESTS_PER_MINUTE) {
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((60_000 - (now % 60_000)) / 1_000)) };
      }
      await ctx.db.patch(existing._id, { count: existing.count + 1 });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const expired = await ctx.db.query("public_lead_rate_limits")
      .withIndex("by_expires_at", (q) => q.lte("expires_at", now))
      .take(10);
    for (const bucket of expired) await ctx.db.delete(bucket._id);

    await ctx.db.insert("public_lead_rate_limits", {
      window_key: windowKey,
      count: 1,
      expires_at: (minute + 2) * 60_000,
    });
    return { allowed: true, retryAfterSeconds: 0 };
  },
});

export const record = internalMutation({
  args: {
    full_name: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    company: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const fullName = clean(args.full_name);
    const email = clean(args.email).toLowerCase();
    const phone = clean(args.phone) || "not provided";
    const companyName = clean(args.company) || fullName + " — website inquiry";
    if (!fullName || fullName.length > 120 || !emailOk(email) || email.length > 254 ||
        phone.length > 80 || companyName.length > 160) throw new Error("Invalid lead details");

    const configuredWorkspaceId = process.env.PUBLIC_LEAD_WORKSPACE_ID;
    let workspace: any = null;
    if (configuredWorkspaceId) {
      const normalizedWorkspaceId = ctx.db.normalizeId("workspaces", configuredWorkspaceId);
      if (normalizedWorkspaceId) workspace = await ctx.db.get(normalizedWorkspaceId);
      if (!workspace) throw new Error("Configured public lead workspace was not found");
    } else {
      const matches = await ctx.db.query("workspaces")
        .withIndex("by_name", (q: any) => q.eq("name", "ZA Media"))
        .take(2);
      if (matches.length !== 1) {
        throw new Error(matches.length === 0
          ? "ZA Media workspace is not initialized"
          : "Public lead workspace is ambiguous; configure PUBLIC_LEAD_WORKSPACE_ID");
      }
      workspace = matches[0];
    }

    const now = new Date().toISOString();
    const idempotencyKey = "website:" + email + ":" + now.slice(0, 10);
    const existingLead = await ctx.db
      .query("leads")
      .withIndex("by_idempotency", (q) => q.eq("idempotency_key", idempotencyKey))
      .first();
    if (existingLead && existingLead.workspace_id === workspace._id.toString()) {
      return { ok: true, duplicate: true, lead_id: existingLead._id.toString() };
    }
    if (existingLead) {
      throw new Error("Public lead idempotency key is already owned by another workspace");
    }

    const companyId = await ctx.db.insert("companies", {
      workspace_id: workspace._id.toString(),
      name: companyName,
      industry: "Marketing inquiry",
      country: "unspecified",
      created_at: now,
      updated_at: now,
    });
    const contactId = await ctx.db.insert("contacts", {
      workspace_id: workspace._id.toString(),
      company_id: companyId.toString(),
      full_name: fullName,
      email,
      phone,
      job_title: "Inbound inquiry",
      is_decision_maker: false,
      created_at: now,
    });
    const leadId = await ctx.db.insert("leads", {
      workspace_id: workspace._id.toString(),
      company_id: companyId.toString(),
      contact_id: contactId.toString(),
      idempotency_key: idempotencyKey,
      contact_name: fullName,
      company_name: companyName,
      email,
      phone,
      source: "Website",
      industry: "Marketing Strategy & Planning",
      monthly_budget: 0,
      estimated_value: 0,
      stage: "intake",
      status: "new",
      last_activity: now,
      assigned_agent: "za-website-intake",
      automation_status: "received_human_review_required",
      likes_count: 0,
      liked_by_me: false,
      created_at: now,
      updated_at: now,
    });
    await ctx.db.insert("audit_logs", {
      workspace_id: workspace._id.toString(),
      action: "website_lead_received",
      entity_type: "lead",
      entity_id: leadId.toString(),
      actor: "public-website",
      details: { source: "landing_page", email, requested_service: "Marketing Strategy & Planning" },
      created_at: now,
    });
    return { ok: true, duplicate: false, lead_id: leadId.toString() };
  },
});

export const submit = httpAction(async (ctx, request) => {
  const origin = request.headers.get("origin") ?? "";
  const originAllowed = ALLOWED_PUBLIC_LEAD_ORIGINS.has(origin);

  if (request.method === "OPTIONS") {
    if (!originAllowed) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: leadCorsHeaders(origin) });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!originAllowed) return new Response("Forbidden", { status: 403 });

  const rateLimit = await ctx.runMutation(anyApi.publicLead.consumeRateLimit, {});
  if (!rateLimit.allowed) {
    const response = leadJsonResponse({ ok: false, error: "Lead intake rate limit exceeded" }, 429, origin);
    response.headers.set("Retry-After", String(rateLimit.retryAfterSeconds));
    return response;
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return leadJsonResponse({ ok: false, error: "Content-Type must be application/json" }, 415, origin);
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) {
    return leadJsonResponse({ ok: false, error: "Request body too large" }, 413, origin);
  }

  let body: any;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return leadJsonResponse({ ok: false, error: "Invalid JSON" }, 400, origin);
  }
  if (clean(body?.website)) return leadJsonResponse({ ok: true }, 200, origin);
  if (!isValidLeadPayload(body)) {
    return leadJsonResponse({ ok: false, error: "Invalid lead details" }, 400, origin);
  }

  try {
    const result = await ctx.runMutation(anyApi.publicLead.record, {
      full_name: clean(body.full_name),
      email: clean(body.email),
      phone: clean(body.phone) || undefined,
      company: clean(body.company) || undefined,
    });
    return leadJsonResponse(result, result.duplicate ? 200 : 201, origin);
  } catch {
    return leadJsonResponse(
      { ok: false, error: "Lead intake failed" },
      400,
      origin,
    );
  }
});
