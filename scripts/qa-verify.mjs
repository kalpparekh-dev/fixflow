import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

/**
 * Loads a repository TypeScript module inside Node without Next runtime
 * dependencies by stubbing `@/lib/env`, `@/lib/supabase/server`, and `next/server`.
 */
let mockGeminiKey = null;

function loadRepoTsModule(relPath, extraStubs = {}) {
  const fullPath = path.join(WEB_ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  const stubs = {
    "@/lib/env": {
      getAppBaseUrl: () => "https://fixflow.example.test",
      getGeminiApiKey: () => mockGeminiKey,
      getPublicSupabaseEnv: () => ({
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_test",
      }),
    },
    "@/lib/ai/classify-complaint":
      relPath === "lib/ai/classify-complaint.ts"
        ? undefined
        : loadRepoTsModule("lib/ai/classify-complaint.ts", extraStubs),
    "next/headers": {
      cookies: async () => ({ getAll: () => [] }),
      headers: async () => new Headers(),
    },
    "@/lib/supabase/server": {
      createClient: async () => {
        throw new Error("createClient should not be called in unit tests");
      },
    },
    "next/server": {
      NextResponse: {
        json(body, init = {}) {
          const headers = new Map();
          if (init.headers && typeof init.headers === "object") {
            for (const [k, v] of Object.entries(init.headers)) {
              headers.set(k.toLowerCase(), String(v));
            }
          }
          return {
            status: init.status ?? 200,
            body,
            headers,
          };
        },
      },
    },
    ...extraStubs,
  };

  function localRequire(id) {
    if (Object.hasOwn(stubs, id)) {
      return stubs[id];
    }
    return require(id);
  }

  const fn = new vm.Script(
    `(function (exports, require, module, __filename, __dirname) {\n${outputText}\n})`,
    { filename: fullPath }
  ).runInThisContext();

  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

async function runUnitChecks() {
  const analytics = loadRepoTsModule("lib/analytics/admin-analytics.ts");
  const templates = loadRepoTsModule("lib/email/templates.ts");
  const rateLimit = loadRepoTsModule("lib/api/rate-limit.ts");

  // 1. CSV Formula Neutralization
  assert.equal(analytics.escapeCsvCell(null), "");
  assert.equal(analytics.escapeCsvCell(undefined), "");
  assert.equal(analytics.escapeCsvCell("Normal Title"), "Normal Title");
  assert.equal(analytics.escapeCsvCell('He said "hi"'), '"He said ""hi"""');
  assert.equal(analytics.escapeCsvCell("=CMD('calc')"), `"'=CMD('calc')"`);
  assert.equal(analytics.escapeCsvCell("+1+1"), `"'+1+1"`);
  assert.equal(analytics.escapeCsvCell("-2+3"), `"'-2+3"`);
  assert.equal(analytics.escapeCsvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  assert.equal(analytics.escapeCsvCell("\t=1+1"), `"'\t=1+1"`);
  assert.equal(analytics.escapeCsvCell("  =HYPERLINK()"), `"'  =HYPERLINK()"`);

  // 2. UTC Analytics Date Filtering
  const fixedNow = new Date("2026-06-15T14:22:10.000Z");
  const filter7d = analytics.resolveAnalyticsDateFilter({
    range: "7d",
    now: fixedNow,
  });
  assert.equal(filter7d.fromDate, "2026-06-09");
  assert.equal(filter7d.toDate, "2026-06-15");
  assert.equal(filter7d.startAt, "2026-06-09T00:00:00.000Z");
  assert.equal(filter7d.endExclusive, "2026-06-16T00:00:00.000Z");
  assert.equal(filter7d.validationError, null);

  const filterAll = analytics.resolveAnalyticsDateFilter({
    range: "all",
    now: fixedNow,
  });
  assert.equal(filterAll.startAt, null);
  assert.equal(filterAll.endExclusive, null);

  const invalidCustom = analytics.resolveAnalyticsDateFilter({
    range: "custom",
    from: "2026-06-10",
    to: "2026-06-01",
    now: fixedNow,
  });
  assert.ok(invalidCustom.validationError);

  const validCustom = analytics.resolveAnalyticsDateFilter({
    range: "custom",
    from: "2026-06-01",
    to: "2026-06-10",
    now: fixedNow,
  });
  assert.equal(validCustom.validationError, null);
  assert.equal(validCustom.startAt, "2026-06-01T00:00:00.000Z");
  assert.equal(validCustom.endExclusive, "2026-06-11T00:00:00.000Z");

  // 3. Email HTML & Path Sanitization
  assert.equal(
    templates.escapeHtml(`<script>alert("x&y'z")</script>`),
    "&lt;script&gt;alert(&quot;x&amp;y&#39;z&quot;)&lt;/script&gt;"
  );

  const maliciousEmail = templates.renderComplaintEmail(
    "complaint_submitted",
    `Leak <script>alert(1)</script>\r\nBcc: attacker@example.com`,
    {
      recipientName: `<b>Bob</b>`,
      ticketCode: "FF-1001",
      title: `<img src=x onerror=alert(1)>`,
      complaintPath: "//evil.example/phish",
    }
  );
  assert.ok(!maliciousEmail.html.includes("<script>"));
  assert.ok(!maliciousEmail.html.includes("<img src=x"));
  assert.ok(!maliciousEmail.html.includes("//evil.example/phish"));
  assert.ok(
    maliciousEmail.html.includes("https://fixflow.example.test/dashboard\"")
  );

  const validEmail = templates.renderComplaintEmail(
    "assignment_created",
    "Assigned task",
    {
      recipientName: "Alex",
      ticketCode: "FF-2042",
      title: "HVAC Noise",
      complaintPath: "/dashboard/complaints/11111111-1111-1111-1111-111111111111",
    }
  );
  assert.ok(
    validEmail.html.includes(
      "https://fixflow.example.test/dashboard/complaints/11111111-1111-1111-1111-111111111111"
    )
  );

  // 4. Rate Limiter Sliding Window
  const keyA = `qa-test-a-${Date.now()}`;
  const keyB = `qa-test-b-${Date.now()}`;
  assert.equal(rateLimit.checkRateLimit({ key: keyA, limit: 2, windowMs: 60_000 }).allowed, true);
  assert.equal(rateLimit.checkRateLimit({ key: keyA, limit: 2, windowMs: 60_000 }).allowed, true);
  const blocked = rateLimit.checkRateLimit({ key: keyA, limit: 2, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(rateLimit.checkRateLimit({ key: keyB, limit: 2, windowMs: 60_000 }).allowed, true);

  const rlResp = rateLimit.rateLimitExceededResponse(blocked.retryAfterSeconds);
  assert.equal(rlResp.status, 429);
  assert.equal(rlResp.headers.get("retry-after"), String(blocked.retryAfterSeconds));

  // 5. Strict Bearer Authorization Header Parsing (Fail-Closed)
  const serverModule = loadRepoTsModule("lib/supabase/server.ts");
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader(null), { kind: "none" });
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader("   "), { kind: "none" });
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader("Basic dXNlcjpwYXNz"), { kind: "invalid" });
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader("Bearer"), { kind: "invalid" });
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader("Bearer short"), { kind: "invalid" });
  assert.deepEqual(serverModule.parseBearerAuthorizationHeader("Bearer abcdefghij klmnop"), { kind: "invalid" });
  assert.deepEqual(
    serverModule.parseBearerAuthorizationHeader(`Bearer ${"a".repeat(9000)}`),
    { kind: "invalid" }
  );
  assert.deepEqual(
    serverModule.parseBearerAuthorizationHeader("Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.sig_123"),
    { kind: "bearer", token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.sig_123" }
  );

  // 6. AI Intelligence Suite (Classification, Priority, Dept Matching, Summary, Duplicates, Recurring)
  const classifier = loadRepoTsModule("lib/ai/classify-complaint.ts");
  const summarizer = loadRepoTsModule("lib/ai/summarize-complaint.ts");
  const dupDetector = loadRepoTsModule("lib/ai/duplicate-detection.ts");
  const recurring = loadRepoTsModule("lib/ai/recurring-intelligence.ts");

  const orgDepts = [
    { id: "dept-plb", name: "Plumbing & Water", code: "PLB" },
    { id: "dept-elc", name: "Electrical Systems", code: "ELC" },
  ];

  // Missing Gemini key -> safe deterministic fallback + priority signals + department recommendation
  mockGeminiKey = null;
  const missingKeyRes = await classifier.classifyComplaintText(
    "Sparks and smoke from breaker panel",
    "Visible electrical sparks coming from room 204 socket.",
    orgDepts
  );
  assert.equal(missingKeyRes.usedAi, false);
  assert.equal(missingKeyRes.category, "electrical");
  assert.equal(missingKeyRes.priority, "urgent");
  assert.equal(missingKeyRes.recommendedDepartment.id, "dept-elc");
  assert.equal(missingKeyRes.recommendedDepartment.manualAssignmentRequired, false);
  assert.ok(missingKeyRes.safetyAdvisory.includes("advisory"));

  // Valid model JSON -> strictly matches dept catalog & rejects hallucinated dept names
  const validModelRes = classifier.validateClassificationModelOutput(
    JSON.stringify({
      category: "plumbing",
      priority: "high",
      confidence: 0.91,
      summary: "Leaking overhead pipe in corridor.",
      explanation: "Plumbing pipe failure affecting hallway.",
      priorityRationale: "Active water leak poses slip and property risk.",
      departmentName: "PLB",
    }),
    "Pipe leaking in hall",
    "Water dripping rapidly onto hallway tiles.",
    orgDepts
  );
  assert.equal(validModelRes.usedAi, true);
  assert.equal(validModelRes.category, "plumbing");
  assert.equal(validModelRes.priority, "high");
  assert.equal(validModelRes.recommendedDepartment.id, "dept-plb");

  const hallucinatedDeptRes = classifier.validateClassificationModelOutput(
    JSON.stringify({
      category: "security",
      priority: "low",
      departmentName: "Invented External Dept",
    }),
    "Broken door camera",
    "Security camera offline near gate",
    orgDepts
  );
  assert.equal(hallucinatedDeptRes.recommendedDepartment.id, null);
  assert.equal(hallucinatedDeptRes.recommendedDepartment.manualAssignmentRequired, true);

  // Invalid / non-JSON Gemini output -> deterministic fallback
  const badJsonRes = classifier.validateClassificationModelOutput(
    "not json {{{",
    "Water tap dripping",
    "Washroom tap keeps dripping",
    orgDepts
  );
  assert.equal(badJsonRes.usedAi, false);
  assert.equal(badJsonRes.category, "plumbing");

  const badEnumRes = classifier.validateClassificationModelOutput(
    JSON.stringify({ category: "invalid_cat", priority: "blocker" }),
    "Water tap dripping",
    "Washroom tap keeps dripping",
    orgDepts
  );
  assert.equal(badEnumRes.usedAi, false);
  assert.equal(badEnumRes.category, "plumbing");

  // Gemini HTTP 500 failure and timeout fallback checks
  const origFetch = globalThis.fetch;
  try {
    mockGeminiKey = "test-placeholder-key";
    globalThis.fetch = async () => new Response("error", { status: 500 });
    const httpErrRes = await classifier.classifyComplaintText(
      "Leaking ceiling pipe",
      "Heavy water leak in corridor",
      orgDepts
    );
    assert.equal(httpErrRes.usedAi, false);
    assert.equal(httpErrRes.category, "plumbing");

    globalThis.fetch = async () => {
      throw new DOMException("Timed out", "TimeoutError");
    };
    const timeoutRes = await classifier.classifyComplaintText(
      "Minor paint scratch",
      "Cosmetic minor scuff on lobby wall",
      orgDepts
    );
    assert.equal(timeoutRes.usedAi, false);
    assert.equal(timeoutRes.priority, "low");
  } finally {
    mockGeminiKey = null;
    globalThis.fetch = origFetch;
  }

  // Summary validator & fallback
  const summaryRes = await summarizer.summarizeComplaintRecord({
    ticketCode: "FF-0012",
    title: "Broken exhaust fan",
    description: "Exhaust fan stopped spinning in lab 2",
    category: "hvac",
    priority: "medium",
    status: "open",
    departmentName: "Facilities",
    locationLabel: "Lab 2",
    publicTimelineMessages: ["Ticket opened"],
  });
  assert.equal(summaryRes.usedAi, false);
  assert.ok(summaryRes.suggestedNextSteps.length > 0);
  assert.ok(summaryRes.advisoryNote.includes("Advisory"));

  // Duplicate ranker
  const dupMatches = dupDetector.rankDuplicateCandidates({
    title: "Pipe leaking near washroom B",
    description: "Continuous water leak from sink pipe in washroom B.",
    category: "plumbing",
    locationId: "loc-1",
    candidates: [
      {
        id: "c1",
        ticketCode: "FF-0001",
        title: "Sink pipe leaking in washroom B",
        description: "Water leak under sink pipe",
        category: "plumbing",
        status: "in_progress",
        departmentId: "dept-plb",
        locationId: "loc-1",
        createdAt: new Date().toISOString(),
      },
      {
        id: "c2",
        ticketCode: "FF-0002",
        title: "Wi-Fi router offline on Floor 4",
        description: "Internet drops out frequently",
        category: "it_network",
        status: "open",
        departmentId: null,
        locationId: "loc-9",
        createdAt: new Date().toISOString(),
      },
    ],
  });
  assert.equal(dupMatches.length, 1);
  assert.equal(dupMatches[0].ticketCode, "FF-0001");

  // Recurring intelligence
  const nowIso = new Date().toISOString();
  const recReport = await recurring.analyzeRecurringIssues(
    [
      {
        id: "1",
        category: "plumbing",
        priority: "high",
        status: "open",
        title: "Corridor pipe leaking",
        locationId: "loc-1",
        locationLabel: "Block A · Hallway",
        departmentId: "dept-plb",
        departmentName: "Plumbing",
        createdAt: nowIso,
      },
      {
        id: "2",
        category: "plumbing",
        priority: "high",
        status: "assigned",
        title: "Corridor pipe leaking again",
        locationId: "loc-1",
        locationLabel: "Block A · Hallway",
        departmentId: "dept-plb",
        departmentName: "Plumbing",
        createdAt: nowIso,
      },
    ],
    30
  );
  assert.equal(recReport.frequentCategories[0].recentCount, 2);
  assert.equal(recReport.locationHotspots.length, 1);
  assert.equal(recReport.repeatedPatterns.length, 1);

  // 7. Invitation link builder, parser, redirect sanitizer & API lifecycle
  const nodeCrypto = require("node:crypto");
  const inviteLinks = loadRepoTsModule("lib/invites/link.ts");
  const apiValidation = loadRepoTsModule("lib/api/validation.ts");

  const sampleToken = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";
  const generatedUrl = inviteLinks.buildInvitationUrl("https://fixflow.example.test", sampleToken);
  assert.equal(
    generatedUrl,
    `https://fixflow.example.test/onboarding?invite=${sampleToken}`
  );
  assert.equal(inviteLinks.extractInviteToken(sampleToken), sampleToken);
  assert.equal(inviteLinks.extractInviteToken(generatedUrl), sampleToken);
  assert.equal(
    inviteLinks.extractInviteToken(`https://fixflow.example.test/invite/${sampleToken}`),
    sampleToken
  );
  assert.equal(
    inviteLinks.extractInviteToken(`/invite?token=${sampleToken}`),
    sampleToken
  );
  assert.equal(
    inviteLinks.sanitizeNextPath(`/onboarding?invite=${sampleToken}`),
    `/onboarding?invite=${sampleToken}`
  );
  assert.equal(inviteLinks.sanitizeNextPath("https://evil.example/phish"), "/onboarding");
  assert.equal(inviteLinks.sanitizeNextPath("//evil.example/phish"), "/onboarding");

  // Invitation creation + acceptance + expired/revoked error handling against API route handlers
  const insertedInviteRows = [];
  let rpcBehavior = "accept";
  const mockOrgId = "11111111-1111-4111-8111-111111111111";
  const mockDeptId = "22222222-2222-4222-8222-222222222222";
  const mockAdminUserId = "33333333-3333-4333-8333-333333333333";
  const mockJoinerUserId = "44444444-4444-4444-8444-444444444444";

  const mockInviteDb = {
    from(table) {
      if (table === "departments") {
        return {
          select() { return this; },
          eq() { return this; },
          async maybeSingle() {
            return { data: { id: mockDeptId }, error: null };
          },
        };
      }
      if (table === "organization_invites") {
        return {
          insert(row) {
            const created = {
              id: "55555555-5555-4555-8555-555555555555",
              email: row.email,
              role: row.role,
              department_id: row.department_id,
              expires_at: row.expires_at,
              created_at: new Date().toISOString(),
              token_hash: row.token_hash,
              revoked_at: null,
              accepted_at: null,
            };
            insertedInviteRows.push(created);
            return {
              select() { return this; },
              async single() {
                return {
                  data: {
                    id: created.id,
                    email: created.email,
                    role: created.role,
                    department_id: created.department_id,
                    expires_at: created.expires_at,
                    created_at: created.created_at,
                  },
                  error: null,
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    async rpc(fnName, params) {
      assert.equal(fnName, "accept_organization_invite");
      if (rpcBehavior === "accept") {
        const expectedHash = nodeCrypto
          .createHash("sha256")
          .update(params.p_token, "utf8")
          .digest("hex");
        const match = insertedInviteRows.find((r) => r.token_hash === expectedHash);
        if (!match) {
          return { data: null, error: { code: "P0002", message: "Invitation not found" } };
        }
        if (match.revoked_at) {
          return { data: null, error: { code: "P0001", message: "Invitation has been revoked" } };
        }
        if (match.accepted_at) {
          return { data: null, error: { code: "23505", message: "Invitation has already been used" } };
        }
        match.accepted_at = new Date().toISOString();
        return {
          data: {
            organization_id: mockOrgId,
            role: match.role,
            department_id: match.department_id,
          },
          error: null,
        };
      }
      if (rpcBehavior === "expired") {
        return { data: null, error: { code: "P0001", message: "Invitation has expired" } };
      }
      if (rpcBehavior === "revoked") {
        return { data: null, error: { code: "P0001", message: "Invitation has been revoked" } };
      }
      if (rpcBehavior === "mismatch") {
        return { data: null, error: { code: "42501", message: "Invitation email does not match your account" } };
      }
      return { data: null, error: { code: "P0002", message: "Invitation not found" } };
    },
  };

  let currentAuthRole = "admin";
  const inviteCommonStubs = {
    "@/lib/api/rate-limit": rateLimit,
    "@/lib/api/validation": apiValidation,
    "@/lib/supabase/server": {
      createClient: async () => mockInviteDb,
    },
    "@/lib/auth/session": {
      requireOrganizationMember: async () => ({
        ok: true,
        context: {
          userId: mockAdminUserId,
          profile: { organization_id: mockOrgId, role: "admin" },
        },
      }),
      getAuthenticatedContext: async () => ({
        ok: true,
        context: {
          userId: currentAuthRole === "admin" ? mockAdminUserId : mockJoinerUserId,
          profile: {
            organization_id: null,
            role: "reporter",
          },
        },
      }),
    },
  };

  const invitesCreateRoute = loadRepoTsModule("app/api/invites/route.ts", inviteCommonStubs);
  const invitesAcceptRoute = loadRepoTsModule("app/api/invites/accept/route.ts", inviteCommonStubs);

  const createRes = await invitesCreateRoute.POST(
    new Request("https://fixflow.example.test/api/invites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "new.tech@fixflow.example.test",
        role: "technician",
        departmentId: mockDeptId,
        expiresInDays: 7,
      }),
    })
  );
  assert.equal(createRes.status, 201);
  assert.ok(typeof createRes.body.inviteToken === "string" && createRes.body.inviteToken.length === 64);
  assert.equal(insertedInviteRows.length, 1);

  const expectedHash = nodeCrypto
    .createHash("sha256")
    .update(createRes.body.inviteToken, "utf8")
    .digest("hex");
  assert.equal(insertedInviteRows[0].token_hash, expectedHash);
  assert.notEqual(insertedInviteRows[0].token_hash, createRes.body.inviteToken);

  const inviteUrl = inviteLinks.buildInvitationUrl(
    "https://fixflow.example.test",
    createRes.body.inviteToken
  );
  const extractedFromLink = inviteLinks.extractInviteToken(inviteUrl);
  assert.equal(extractedFromLink, createRes.body.inviteToken);

  currentAuthRole = "joiner";
  const acceptRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: extractedFromLink }),
    })
  );
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.membership.organization_id, mockOrgId);
  assert.equal(acceptRes.body.membership.role, "technician");

  // Single-use check: second accept fails 409
  const replayRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: extractedFromLink }),
    })
  );
  assert.equal(replayRes.status, 409);

  // Expired, revoked, mismatch, and unknown token HTTP status handling
  rpcBehavior = "expired";
  const expiredRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: sampleToken }),
    })
  );
  assert.equal(expiredRes.status, 410);
  assert.equal(expiredRes.body.error, "Invitation has expired");

  rpcBehavior = "revoked";
  const revokedRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: sampleToken }),
    })
  );
  assert.equal(revokedRes.status, 410);
  assert.equal(revokedRes.body.error, "Invitation has been revoked");

  rpcBehavior = "mismatch";
  const mismatchRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: sampleToken }),
    })
  );
  assert.equal(mismatchRes.status, 403);

  rpcBehavior = "notfound";
  const unknownRes = await invitesAcceptRoute.POST(
    new Request("https://fixflow.example.test/api/invites/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: sampleToken }),
    })
  );
  assert.equal(unknownRes.status, 404);
  assert.equal(unknownRes.body.error, "Invitation not found");

  // Ensure raw invite tokens are never persisted in browser storage or logs,
  // and login/signup/verify-email preserve invite ?next= paths.
  const membersUiSource = fs.readFileSync(
    path.join(WEB_ROOT, "components/admin/members-management-workspace.tsx"),
    "utf8"
  );
  assert.ok(!/localStorage|sessionStorage|document\.cookie/i.test(membersUiSource));
  assert.ok(/>\s*Close\s*<\/button>/.test(membersUiSource));
  assert.ok(/Copy Link/.test(membersUiSource));
  assert.ok(/before closing this panel/i.test(membersUiSource));

  for (const authComp of [
    "components/auth/login-form.tsx",
    "components/auth/signup-form.tsx",
    "components/auth/verify-email-card.tsx",
  ]) {
    const src = fs.readFileSync(path.join(WEB_ROOT, authComp), "utf8");
    assert.ok(
      src.includes("sanitizeNextPath"),
      `${authComp} must preserve safe next redirect paths`
    );
  }

  // 8. Email notification preferences, secret-key fallback, and request-time connection() checks
  const prevSecretKey = process.env.SUPABASE_SECRET_KEY;
  const prevServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.SUPABASE_SECRET_KEY = "";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "";
    const envMod = loadRepoTsModule("lib/env.ts");
    assert.equal(envMod.hasServerSupabaseSecretKey(), false);
    assert.throws(() => envMod.getServerSupabaseSecretKey(), /Missing SUPABASE_SECRET_KEY/);

    const outboxMod = loadRepoTsModule("lib/email/outbox-worker.ts", {
      "@/lib/env": envMod,
      "@/lib/email/templates": loadRepoTsModule("lib/email/templates.ts"),
      "@/lib/supabase/admin": {
        createAdminClient() {
          throw new Error("createAdminClient should not be called when secret key is missing");
        },
      },
    });
    const fallbackHealth = await outboxMod.getOrgOutboxHealthSummary(mockOrgId);
    assert.equal(fallbackHealth.adminClientConfigured, false);
    assert.deepEqual(fallbackHealth.counts, {
      pending: 0,
      processing: 0,
      accepted: 0,
      failed: 0,
      skipped: 0,
    });
    assert.deepEqual(fallbackHealth.recentAttempts, []);
  } finally {
    if (prevSecretKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecretKey;
    if (prevServiceRoleKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceRoleKey;
  }

  const prefsStore = new Map();
  let activePrefUser = "user-a";
  const prefOrgId = "11111111-1111-4111-8111-111111111111";

  const mockPrefsDb = {
    from(table) {
      assert.equal(table, "notification_preferences");
      const filters = {};
      return {
        select() { return this; },
        eq(col, val) {
          filters[col] = val;
          return this;
        },
        async maybeSingle() {
          const row = prefsStore.get(`${filters.user_id}:${filters.organization_id}`) ?? null;
          return { data: row, error: null };
        },
        upsert(payload) {
          const row = {
            user_id: payload.user_id,
            organization_id: payload.organization_id,
            assignment_emails: payload.assignment_emails,
            status_emails: payload.status_emails,
            resolution_emails: payload.resolution_emails,
            alert_emails: payload.alert_emails,
            updated_at: "2026-12-08T16:45:00.000Z",
          };
          prefsStore.set(`${payload.user_id}:${payload.organization_id}`, row);
          return {
            select() { return this; },
            async single() {
              return { data: row, error: null };
            },
          };
        },
      };
    },
  };

  const prefsRoute = loadRepoTsModule("app/api/notifications/preferences/route.ts", {
    "@/lib/api/rate-limit": rateLimit,
    "@/lib/api/validation": apiValidation,
    "@/lib/supabase/server": {
      createClient: async () => mockPrefsDb,
    },
    "@/lib/auth/session": {
      requireOrganizationMember: async () => ({
        ok: true,
        context: {
          userId: activePrefUser,
          profile: { organization_id: prefOrgId, role: "reporter" },
        },
      }),
    },
  });

  // All 4 default preferences load when no row exists
  const initialPrefsGet = await prefsRoute.GET();
  assert.equal(initialPrefsGet.status, 200);
  assert.deepEqual(initialPrefsGet.body.preferences, {
    assignmentEmails: true,
    statusEmails: true,
    resolutionEmails: true,
    alertEmails: true,
    updatedAt: null,
  });

  // Update one preference, save it, then reload via GET and verify persistence
  const patchPrefRes = await prefsRoute.PATCH(
    new Request("https://fixflow.example.test/api/notifications/preferences", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assignmentEmails: false }),
    })
  );
  assert.equal(patchPrefRes.status, 200);
  assert.equal(patchPrefRes.body.preferences.assignmentEmails, false);
  assert.equal(patchPrefRes.body.preferences.statusEmails, true);
  assert.equal(patchPrefRes.body.preferences.resolutionEmails, true);
  assert.equal(patchPrefRes.body.preferences.alertEmails, true);

  const reloadedPrefsGet = await prefsRoute.GET();
  assert.equal(reloadedPrefsGet.status, 200);
  assert.equal(reloadedPrefsGet.body.preferences.assignmentEmails, false);
  assert.equal(reloadedPrefsGet.body.preferences.statusEmails, true);

  // Another user in the same organization has independent preferences (cannot read user-a's)
  activePrefUser = "user-b";
  const otherUserGet = await prefsRoute.GET();
  assert.equal(otherUserGet.status, 200);
  assert.equal(otherUserGet.body.preferences.assignmentEmails, true);

  const invalidPatch = await prefsRoute.PATCH(
    new Request("https://fixflow.example.test/api/notifications/preferences", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ alertEmails: "not-boolean" }),
    })
  );
  assert.equal(invalidPatch.status, 400);

  const prefsPageSrc = fs.readFileSync(
    path.join(WEB_ROOT, "app/dashboard/notifications/preferences/page.tsx"),
    "utf8"
  );
  assert.ok(
    /connection\(\)/.test(prefsPageSrc) &&
      prefsPageSrc.indexOf("await connection()") <
        prefsPageSrc.indexOf("await requireOrganizationSession"),
    "Email preferences page must await connection() before auth/Supabase session calls"
  );

  const webAuthSrc = fs.readFileSync(
    path.join(WEB_ROOT, "lib/auth/web-auth.ts"),
    "utf8"
  );
  assert.ok(
    /await connection\(\)/.test(webAuthSrc) &&
      webAuthSrc.indexOf("await connection()") <
        webAuthSrc.indexOf("await createClient()"),
    "getServerAuthSession() must await connection() before createClient() to avoid prerendering Date.now() errors"
  );

  // 9. Outbox worker reliability: starvation prevention, stale lease recovery, CAS concurrency, backoff, and idempotency
  {
    let outboxRows = [];
    let mockSeq = 1;
    let resendCalls = [];
    let resendResponder = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: `msg_${mockSeq++}` }),
    });

    const buildOutboxClient = (yieldOnSelect = false) => ({
      from(table) {
        if (table === "profiles") {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() {
              return {
                data: { id: "user-1", is_active: true, email: "member@example.test" },
                error: null,
              };
            },
          };
        }
        if (table === "notification_preferences") {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() {
              return {
                data: {
                  assignment_emails: true,
                  status_emails: true,
                  resolution_emails: true,
                  alert_emails: true,
                },
                error: null,
              };
            },
          };
        }
        assert.equal(table, "email_outbox");

        let mode = "select";
        let updatePatch = null;
        const eqFilters = [];
        const lteFilters = [];
        const ltFilters = [];
        let orderCol = null;
        let orderAsc = true;
        let limitNum = null;

        const matches = (row) => {
          for (const [c, v] of eqFilters) {
            if (row[c] !== v) return false;
          }
          for (const [c, v] of lteFilters) {
            if (String(row[c]) > String(v)) return false;
          }
          for (const [c, v] of ltFilters) {
            if (!(Number(row[c]) < Number(v))) return false;
          }
          return true;
        };

        const execQuery = async () => {
          if (yieldOnSelect && mode === "select") {
            await new Promise((r) => setTimeout(r, 15));
          }
          if (mode === "update") {
            const updated = [];
            for (const row of outboxRows) {
              if (matches(row)) {
                Object.assign(row, updatePatch, {
                  updated_at: new Date(Date.now() + mockSeq++).toISOString(),
                });
                updated.push({ ...row });
              }
            }
            return { data: updated, error: null };
          }
          let result = outboxRows.filter(matches).map((r) => ({ ...r }));
          if (orderCol) {
            result.sort((a, b) =>
              orderAsc
                ? String(a[orderCol]).localeCompare(String(b[orderCol]))
                : String(b[orderCol]).localeCompare(String(a[orderCol]))
            );
          }
          if (limitNum !== null) {
            result = result.slice(0, limitNum);
          }
          return { data: result, error: null };
        };

        const builder = {
          select() { return builder; },
          update(patch) {
            mode = "update";
            updatePatch = patch;
            return builder;
          },
          eq(col, val) {
            eqFilters.push([col, val]);
            return builder;
          },
          lte(col, val) {
            lteFilters.push([col, val]);
            return builder;
          },
          lt(col, val) {
            ltFilters.push([col, val]);
            return builder;
          },
          order(col, opts = {}) {
            orderCol = col;
            orderAsc = opts.ascending !== false;
            return builder;
          },
          limit(n) {
            limitNum = n;
            return builder;
          },
          async maybeSingle() {
            const res = await execQuery();
            return { data: res.data[0] ?? null, error: res.error };
          },
          then(resolve, reject) {
            return execQuery().then(resolve, reject);
          },
        };
        return builder;
      },
    });

    let currentMockClient = buildOutboxClient(false);
    const outboxWorker = loadRepoTsModule("lib/email/outbox-worker.ts", {
      "@/lib/env": {
        getAppBaseUrl: () => "https://fixflow.example.test",
        getResendConfig: () => ({
          apiKey: "re_test_mock_key",
          fromAddress: "FixFlow <notifications@example.test>",
        }),
        hasServerSupabaseSecretKey: () => true,
      },
      "@/lib/email/templates": loadRepoTsModule("lib/email/templates.ts"),
      "@/lib/supabase/admin": {
        createAdminClient: () => currentMockClient,
      },
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("https://api.resend.com/emails")) {
        resendCalls.push({ url: String(url), headers: init?.headers, body: JSON.parse(String(init?.body ?? "{}")) });
        return await resendResponder();
      }
      return originalFetch(url, init);
    };

    try {
      const baseNowMs = Date.parse("2026-12-11T12:00:00.000Z");

      // 9a. Exhausted failed rows do not starve newer pending jobs (even with limit=1)
      outboxRows = [];
      for (let i = 1; i <= 5; i++) {
        outboxRows.push({
          id: `exhausted-${i}`,
          organization_id: mockOrgId,
          recipient_id: null,
          complaint_id: null,
          recipient_email: `old${i}@example.test`,
          event_type: "complaint_submitted",
          preference_category: "status",
          idempotency_key: `key-exhausted-${i}`,
          subject: `Old ${i}`,
          payload: {},
          status: "failed",
          attempts: 5,
          max_attempts: 5,
          last_error: "Old failure",
          next_attempt_at: "2026-12-01T00:00:00.000Z",
          accepted_at: null,
          provider_message_id: null,
          created_at: `2026-12-01T00:00:0${i}.000Z`,
          updated_at: `2026-12-01T00:00:0${i}.000Z`,
        });
      }
      outboxRows.push({
        id: "new-pending-1",
        organization_id: mockOrgId,
        recipient_id: null,
        complaint_id: null,
        recipient_email: "fresh@example.test",
        event_type: "complaint_submitted",
        preference_category: "status",
        idempotency_key: "key-fresh-1",
        subject: "Fresh complaint",
        payload: { ticketCode: "FF-0100", title: "Fresh", complaintPath: "/dashboard/complaints/1" },
        status: "pending",
        attempts: 0,
        max_attempts: 5,
        last_error: null,
        next_attempt_at: "2026-12-11T11:59:00.000Z",
        accepted_at: null,
        provider_message_id: null,
        created_at: "2026-12-11T11:59:00.000Z",
        updated_at: "2026-12-11T11:59:00.000Z",
      });

      const starvationRes = await outboxWorker.processEmailOutboxBatch({
        organizationId: mockOrgId,
        limit: 1,
        nowMs: baseNowMs,
      });
      assert.equal(starvationRes.claimed, 1);
      assert.equal(starvationRes.accepted, 1);
      assert.equal(outboxRows.find((r) => r.id === "new-pending-1").status, "accepted");
      assert.equal(resendCalls[0].headers["Idempotency-Key"], "key-fresh-1");

      // 9b & 9c. Stale processing recovery vs actively leased processing non-reclamation
      resendCalls = [];
      outboxRows = [
        {
          id: "stale-proc",
          organization_id: mockOrgId,
          recipient_id: null,
          complaint_id: null,
          recipient_email: "stale@example.test",
          event_type: "assignment_created",
          preference_category: "assignment",
          idempotency_key: "key-stale-proc",
          subject: "Stale task",
          payload: {},
          status: "processing",
          attempts: 0,
          max_attempts: 5,
          last_error: null,
          next_attempt_at: "2026-12-11T11:55:00.000Z",
          accepted_at: null,
          provider_message_id: null,
          created_at: "2026-12-11T11:50:00.000Z",
          updated_at: "2026-12-11T11:53:00.000Z", // 7m old -> stale (> 2m lease)
        },
        {
          id: "active-proc",
          organization_id: mockOrgId,
          recipient_id: null,
          complaint_id: null,
          recipient_email: "active@example.test",
          event_type: "assignment_created",
          preference_category: "assignment",
          idempotency_key: "key-active-proc",
          subject: "Active task",
          payload: {},
          status: "processing",
          attempts: 0,
          max_attempts: 5,
          last_error: null,
          next_attempt_at: "2026-12-11T12:01:30.000Z",
          accepted_at: null,
          provider_message_id: null,
          created_at: "2026-12-11T11:59:20.000Z",
          updated_at: "2026-12-11T11:59:30.000Z", // 30s old -> actively leased (< 2m lease)
        },
      ];

      const recoveryPass = await outboxWorker.processEmailOutboxBatch({
        organizationId: mockOrgId,
        limit: 10,
        nowMs: baseNowMs,
      });
      assert.equal(recoveryPass.claimed, 0);
      assert.equal(resendCalls.length, 0);

      const recoveredRow = outboxRows.find((r) => r.id === "stale-proc");
      assert.equal(recoveredRow.status, "failed");
      assert.equal(recoveredRow.attempts, 1);
      assert.equal(recoveredRow.next_attempt_at, new Date(baseNowMs + 60_000).toISOString());

      const activeRow = outboxRows.find((r) => r.id === "active-proc");
      assert.equal(activeRow.status, "processing");
      assert.equal(activeRow.attempts, 0);

      // Once backoff expires, stale-recovered row sends with its exact original Idempotency-Key
      const retryRecoveredPass = await outboxWorker.processEmailOutboxBatch({
        organizationId: mockOrgId,
        limit: 10,
        nowMs: baseNowMs + 61_000,
      });
      assert.equal(retryRecoveredPass.claimed, 1);
      assert.equal(retryRecoveredPass.accepted, 1);
      assert.equal(recoveredRow.status, "accepted");
      assert.equal(recoveredRow.attempts, 2);
      assert.equal(resendCalls[0].headers["Idempotency-Key"], "key-stale-proc");

      // 9d. Concurrent workers cannot claim the same job twice
      resendCalls = [];
      currentMockClient = buildOutboxClient(true);
      outboxRows = [
        {
          id: "race-job",
          organization_id: mockOrgId,
          recipient_id: null,
          complaint_id: null,
          recipient_email: "race@example.test",
          event_type: "complaint_submitted",
          preference_category: "status",
          idempotency_key: "key-race-job",
          subject: "Race test",
          payload: {},
          status: "pending",
          attempts: 0,
          max_attempts: 5,
          last_error: null,
          next_attempt_at: "2026-12-11T11:59:00.000Z",
          accepted_at: null,
          provider_message_id: null,
          created_at: "2026-12-11T11:59:00.000Z",
          updated_at: "2026-12-11T11:59:00.000Z",
        },
      ];

      const [workerA, workerB] = await Promise.all([
        outboxWorker.processEmailOutboxBatch({ organizationId: mockOrgId, limit: 5, nowMs: baseNowMs }),
        outboxWorker.processEmailOutboxBatch({ organizationId: mockOrgId, limit: 5, nowMs: baseNowMs }),
      ]);
      assert.equal(workerA.claimed + workerB.claimed, 1);
      assert.equal(workerA.accepted + workerB.accepted, 1);
      assert.equal(resendCalls.length, 1);

      // 9e. Retry limits & exponential backoff quarantine exhausted rows
      currentMockClient = buildOutboxClient(false);
      resendCalls = [];
      resendResponder = async () => ({
        ok: false,
        status: 500,
        json: async () => ({ message: "Temporary Resend outage" }),
      });
      outboxRows = [
        {
          id: "retry-job",
          organization_id: mockOrgId,
          recipient_id: null,
          complaint_id: null,
          recipient_email: "retry@example.test",
          event_type: "complaint_submitted",
          preference_category: "status",
          idempotency_key: "key-retry-job",
          subject: "Retry test",
          payload: {},
          status: "pending",
          attempts: 0,
          max_attempts: 5,
          last_error: null,
          next_attempt_at: "2026-12-11T11:59:00.000Z",
          accepted_at: null,
          provider_message_id: null,
          created_at: "2026-12-11T11:59:00.000Z",
          updated_at: "2026-12-11T11:59:00.000Z",
        },
      ];

      let simNow = baseNowMs;
      const expectedBackoffMinutes = [1, 2, 4, 8];
      for (let attempt = 1; attempt <= 5; attempt++) {
        const res = await outboxWorker.processEmailOutboxBatch({
          organizationId: mockOrgId,
          limit: 5,
          nowMs: simNow,
        });
        assert.equal(res.claimed, 1);
        assert.equal(res.failed, 1);
        assert.equal(outboxRows[0].attempts, attempt);
        if (attempt < 5) {
          assert.equal(
            outboxRows[0].next_attempt_at,
            new Date(simNow + expectedBackoffMinutes[attempt - 1] * 60_000).toISOString()
          );
          simNow = Date.parse(outboxRows[0].next_attempt_at) + 1000;
        } else {
          assert.equal(outboxRows[0].next_attempt_at, "9999-12-31T23:59:59.999Z");
        }
      }
      assert.equal(resendCalls.length, 5);
      assert.ok(resendCalls.every((c) => c.headers["Idempotency-Key"] === "key-retry-job"));

      // Subsequent run after max_attempts=5 must not reclaim the exhausted job
      const afterMaxRes = await outboxWorker.processEmailOutboxBatch({
        organizationId: mockOrgId,
        limit: 5,
        nowMs: simNow + 3_600_000,
      });
      assert.equal(afterMaxRes.claimed, 0);
      assert.equal(resendCalls.length, 5);
    } finally {
      globalThis.fetch = originalFetch;
    }
  }

  // 10. Production-safe APP_BASE_URL validation & email template link generation
  {
    const savedEnv = {
      NODE_ENV: process.env.NODE_ENV,
      APP_BASE_URL: process.env.APP_BASE_URL,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    };

    try {
      const envReal = loadRepoTsModule("lib/env.ts");
      const templatesReal = loadRepoTsModule("lib/email/templates.ts", {
        "@/lib/env": envReal,
      });

      // 10a. Development preserves localhost fallback when unset
      process.env.NODE_ENV = "development";
      delete process.env.APP_BASE_URL;
      delete process.env.NEXT_PUBLIC_APP_URL;
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      assert.equal(envReal.getAppBaseUrl(), "http://localhost:3000");

      // 10b. Valid production HTTPS APP_BASE_URL (trailing slash normalized)
      process.env.NODE_ENV = "production";
      process.env.APP_BASE_URL = "https://portal.fixflow.example.com/";
      assert.equal(envReal.getAppBaseUrl(), "https://portal.fixflow.example.com");

      const prodEmail = templatesReal.renderComplaintEmail(
        "complaint_submitted",
        "[FixFlow] Test",
        {
          ticketCode: "FF-0009",
          title: "Production link test",
          complaintPath: "/dashboard/complaints/1234",
        }
      );
      assert.ok(
        prodEmail.html.includes('href="https://portal.fixflow.example.com/dashboard/complaints/1234"')
      );
      assert.ok(
        prodEmail.text.includes("https://portal.fixflow.example.com/dashboard/complaints/1234")
      );
      assert.ok(!prodEmail.html.includes("localhost"));

      // 10c. Missing production URL throws clearly (never silently falls back to localhost)
      delete process.env.APP_BASE_URL;
      delete process.env.NEXT_PUBLIC_APP_URL;
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      assert.throws(() => envReal.getAppBaseUrl(), /Missing production APP_BASE_URL/);

      // 10d. Safe Vercel production URL fallback when explicit APP_BASE_URL is omitted
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "fixflow-prod.vercel.app";
      assert.equal(envReal.getAppBaseUrl(), "https://fixflow-prod.vercel.app");
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

      // 10e. Rejection of HTTP URLs in production
      process.env.APP_BASE_URL = "http://portal.fixflow.example.com";
      assert.throws(() => envReal.getAppBaseUrl(), /Invalid production APP_BASE_URL/);

      process.env.APP_BASE_URL = "http://localhost:3000";
      assert.throws(() => envReal.getAppBaseUrl(), /Invalid production APP_BASE_URL/);

      // 10f. Rejection of invalid URLs and localhost/loopback HTTPS hostnames in production
      for (const badProdUrl of [
        "not-a-valid-url",
        "https://localhost:3000",
        "https://127.0.0.1:3000",
        "https://[::1]:3000",
        "https://user:secret@portal.fixflow.example.com",
        "javascript:alert(1)",
      ]) {
        process.env.APP_BASE_URL = badProdUrl;
        assert.throws(
          () => envReal.getAppBaseUrl(),
          /Invalid production APP_BASE_URL/,
          `Expected rejection for production APP_BASE_URL=${badProdUrl}`
        );
      }
    } finally {
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }

  // 11. QR scanning entry flow: token preservation, valid/invalid/inactive/cross-org lookup
  {
    const qrTokenOrgA = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718";
    const qrTokenInactive = "b1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718";
    const orgAId = "11111111-1111-4111-8111-111111111111";
    const orgBId = "99999999-9999-4999-8999-999999999999";
    let activeLookupSession = {
      ok: true,
      context: {
        userId: "reporter-a",
        profile: { organization_id: orgAId, role: "reporter" },
      },
    };

    const mockLocations = [
      {
        id: "loc-org-a-active",
        organization_id: orgAId,
        name: "Science Block Lab 2",
        building: "Science Block",
        floor: "2",
        room_code: "SB-204",
        parent_location_id: null,
        qr_token: qrTokenOrgA,
        is_active: true,
      },
      {
        id: "loc-org-a-inactive",
        organization_id: orgAId,
        name: "Closed Annex",
        building: "Annex",
        floor: "1",
        room_code: "AX-101",
        parent_location_id: null,
        qr_token: qrTokenInactive,
        is_active: false,
      },
    ];

    const qrLookupRoute = loadRepoTsModule("app/api/locations/qr/[token]/route.ts", {
      "@/lib/api/rate-limit": rateLimit,
      "@/lib/api/validation": apiValidation,
      "@/lib/auth/session": {
        requireOrganizationMember: async () => activeLookupSession,
      },
      "@/lib/supabase/server": {
        createClient: async () => ({
          from(table) {
            assert.equal(table, "locations");
            const filters = {};
            return {
              select() { return this; },
              eq(col, val) {
                filters[col] = val;
                return this;
              },
              async maybeSingle() {
                const hit = mockLocations.find(
                  (loc) =>
                    loc.organization_id === filters.organization_id &&
                    loc.qr_token === filters.qr_token &&
                    loc.is_active === filters.is_active
                );
                if (!hit) return { data: null, error: null };
                return {
                  data: {
                    id: hit.id,
                    name: hit.name,
                    building: hit.building,
                    floor: hit.floor,
                    room_code: hit.room_code,
                    parent_location_id: hit.parent_location_id,
                  },
                  error: null,
                };
              },
            };
          },
        }),
      },
    });

    // Valid token for member of Organization A
    const validQrRes = await qrLookupRoute.GET(
      new Request(`https://fixflow.example.test/api/locations/qr/${qrTokenOrgA}`),
      { params: Promise.resolve({ token: qrTokenOrgA }) }
    );
    assert.equal(validQrRes.status, 200);
    assert.equal(validQrRes.body.location.id, "loc-org-a-active");
    assert.equal(validQrRes.body.location.name, "Science Block Lab 2");

    // Invalid / malformed tokens return 400
    for (const badToken of ["short", "invalid$token!1234567890"]) {
      const badRes = await qrLookupRoute.GET(
        new Request(`https://fixflow.example.test/api/locations/qr/${badToken}`),
        { params: Promise.resolve({ token: badToken }) }
      );
      assert.equal(badRes.status, 400);
    }

    // Unknown/rotated or inactive tokens return 404
    for (const missingToken of [
      "ffffffffffffffffffffffffffffffffffffffffffffffff",
      qrTokenInactive,
    ]) {
      const missingRes = await qrLookupRoute.GET(
        new Request(`https://fixflow.example.test/api/locations/qr/${missingToken}`),
        { params: Promise.resolve({ token: missingToken }) }
      );
      assert.equal(missingRes.status, 404);
      assert.equal(missingRes.body.error, "Location not found");
    }

    // Cross-organization member cannot resolve Organization A's active token
    activeLookupSession = {
      ok: true,
      context: {
        userId: "reporter-b",
        profile: { organization_id: orgBId, role: "reporter" },
      },
    };
    const crossOrgQrRes = await qrLookupRoute.GET(
      new Request(`https://fixflow.example.test/api/locations/qr/${qrTokenOrgA}`),
      { params: Promise.resolve({ token: qrTokenOrgA }) }
    );
    assert.equal(crossOrgQrRes.status, 404);
    assert.equal(crossOrgQrRes.body.location, undefined);

    // Token preservation & route wiring assertions
    assert.equal(
      inviteLinks.sanitizeNextPath(`/qr/${qrTokenOrgA}`),
      `/qr/${qrTokenOrgA}`
    );
    const settingsUiSrc = fs.readFileSync(
      path.join(WEB_ROOT, "components/admin/organization-settings-workspace.tsx"),
      "utf8"
    );
    assert.ok(
      settingsUiSrc.includes("buildLocationQrUrl") && settingsUiSrc.includes("QrCodeModal"),
      "Admin settings must build QR URLs via buildLocationQrUrl and render QrCodeModal"
    );
  }

  // 12. QR code generation, PNG validation, print poster, rotation invalidation, and Admin RBAC
  {
    const qrHelper = loadRepoTsModule("lib/qr/qrcode.ts");
    const tokenLoc1 = "111111111111111111111111111111111111111111111111";
    const tokenLoc2 = "222222222222222222222222222222222222222222222222";
    const loc1Id = "11111111-1111-4111-8111-111111111101";
    const loc2Id = "11111111-1111-4111-8111-111111111102";
    const locInactiveId = "11111111-1111-4111-8111-111111111103";
    const orgId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    // Multiple distinct active locations produce distinct /qr/<token> URLs
    const urlRes1 = qrHelper.buildLocationQrUrl({
      token: tokenLoc1,
      serverAppBaseUrl: "https://fixflow.example.com",
      browserOrigin: "https://fixflow.example.com",
      isProduction: true,
    });
    const urlRes2 = qrHelper.buildLocationQrUrl({
      token: tokenLoc2,
      serverAppBaseUrl: "https://fixflow.example.com",
      browserOrigin: "https://fixflow.example.com",
      isProduction: true,
    });
    assert.equal(urlRes1.ok, true);
    assert.equal(urlRes2.ok, true);
    assert.equal(urlRes1.url, `https://fixflow.example.com/qr/${tokenLoc1}`);
    assert.equal(urlRes2.url, `https://fixflow.example.com/qr/${tokenLoc2}`);
    assert.notEqual(urlRes1.url, urlRes2.url);

    // Production mode rejects localhost / HTTP and falls back safely to validated HTTPS serverAppBaseUrl
    const prodFromLocalhostBrowser = qrHelper.buildLocationQrUrl({
      token: tokenLoc1,
      serverAppBaseUrl: "https://app.fixflow.example.com",
      browserOrigin: "http://localhost:3000",
      isProduction: true,
    });
    assert.equal(prodFromLocalhostBrowser.ok, true);
    assert.equal(
      prodFromLocalhostBrowser.url,
      `https://app.fixflow.example.com/qr/${tokenLoc1}`
    );

    const prodNoHttpsAvailable = qrHelper.buildLocationQrUrl({
      token: tokenLoc1,
      serverAppBaseUrl: "http://localhost:3000",
      browserOrigin: "http://localhost:3000",
      isProduction: true,
    });
    assert.equal(prodNoHttpsAvailable.ok, false);

    const prodInvalidHttpBrowserNoServer = qrHelper.buildLocationQrUrl({
      token: tokenLoc1,
      serverAppBaseUrl: "http://127.0.0.1:3000",
      browserOrigin: "http://fixflow.internal",
      isProduction: true,
    });
    assert.equal(prodInvalidHttpBrowserNoServer.ok, false);

    // Non-production allows local development origin
    const devOriginRes = qrHelper.buildLocationQrUrl({
      token: tokenLoc1,
      serverAppBaseUrl: "http://localhost:3000",
      browserOrigin: "http://localhost:3000",
      isProduction: false,
    });
    assert.equal(devOriginRes.ok, true);
    assert.equal(devOriginRes.url, `http://localhost:3000/qr/${tokenLoc1}`);

    // Missing / malformed tokens rejected cleanly
    assert.equal(
      qrHelper.buildLocationQrUrl({
        token: "",
        serverAppBaseUrl: "https://fixflow.example.com",
        isProduction: true,
      }).ok,
      false
    );
    assert.equal(
      qrHelper.buildLocationQrUrl({
        token: "bad$token",
        serverAppBaseUrl: "https://fixflow.example.com",
        isProduction: true,
      }).ok,
      false
    );

    // PNG generation produces valid PNG binary data (distinct per location URL)
    const png1 = await qrHelper.generateQrPngDataUrl(urlRes1.url, { width: 512 });
    const png2 = await qrHelper.generateQrPngDataUrl(urlRes2.url, { width: 512 });
    assert.ok(png1.startsWith("data:image/png;base64,"));
    assert.ok(png2.startsWith("data:image/png;base64,"));
    assert.notEqual(png1, png2);
    const pngBuf1 = Buffer.from(png1.slice("data:image/png;base64,".length), "base64");
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.ok(pngBuf1.subarray(0, 8).equals(pngMagic), "Generated buffer must start with PNG magic header");
    assert.ok(pngBuf1.length > 500, "Generated QR PNG should be a non-trivial image");
    assert.equal(qrHelper.buildSafeQrFilename("Science Lab / 204!"), "fixflow-qr-science-lab-204.png");

    // Print poster and UI wiring checks
    const modalSrc = fs.readFileSync(
      path.join(WEB_ROOT, "components/admin/qr-code-modal.tsx"),
      "utf8"
    );
    const globalsSrc = fs.readFileSync(
      path.join(WEB_ROOT, "app/globals.css"),
      "utf8"
    );
    assert.ok(modalSrc.includes('id="fixflow-qr-print-sheet"'));
    assert.ok(modalSrc.includes("Download PNG"));
    assert.ok(modalSrc.includes("Print Poster"));
    assert.ok(modalSrc.includes("Scan to report a maintenance issue"));
    assert.ok(
      fs
        .readFileSync(
          path.join(WEB_ROOT, "components/admin/organization-settings-workspace.tsx"),
          "utf8"
        )
        .includes("View QR Code")
    );
    assert.ok(globalsSrc.includes("@media print") && globalsSrc.includes("#fixflow-qr-print-sheet"));

    // End-to-end API tests: QR rotation invalidates old token & Admin RBAC hides qr_token and blocks mutations
    const dbRows = [
      {
        id: loc1Id,
        organization_id: orgId,
        name: "North Hostel",
        building: "Block A",
        floor: "1",
        room_code: "NA-101",
        parent_location_id: null,
        qr_token: tokenLoc1,
        is_active: true,
        created_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: loc2Id,
        organization_id: orgId,
        name: "Library Wing",
        building: "Central",
        floor: "2",
        room_code: "LIB-202",
        parent_location_id: null,
        qr_token: tokenLoc2,
        is_active: true,
        created_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: locInactiveId,
        organization_id: orgId,
        name: "Old Store",
        building: "Annex",
        floor: "G",
        room_code: "OLD-01",
        parent_location_id: null,
        qr_token: "333333333333333333333333333333333333333333333333",
        is_active: false,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ];

    let currentRole = "admin";
    let currentUserId = "admin-user-1";
    const mockAuthSession = async (allowedRoles) => {
      if (allowedRoles && !allowedRoles.includes(currentRole)) {
        return {
          ok: false,
          response: { status: 403, body: { error: "Forbidden" }, headers: new Map() },
        };
      }
      return {
        ok: true,
        context: {
          userId: currentUserId,
          profile: { organization_id: orgId, role: currentRole },
        },
      };
    };

    function createLocationsClient() {
      return {
        from(table) {
          assert.equal(table, "locations");
          const state = {
            mode: "select",
            columns: "*",
            patch: null,
            filters: {},
            orderBy: null,
          };
          const builder = {
            select(cols) {
              if (state.mode !== "update" && state.mode !== "insert") {
                state.mode = "select";
              }
              state.columns = cols || "*";
              return builder;
            },
            update(patch) {
              state.mode = "update";
              state.patch = patch;
              return builder;
            },
            insert(row) {
              state.mode = "insert";
              state.patch = row;
              return builder;
            },
            eq(col, val) {
              state.filters[col] = val;
              return builder;
            },
            order(col, opts = {}) {
              state.orderBy = { col, ascending: opts.ascending !== false };
              return builder;
            },
            _applyFilters() {
              return dbRows.filter((row) =>
                Object.entries(state.filters).every(([k, v]) => row[k] === v)
              );
            },
            _pick(row) {
              if (!state.columns || state.columns === "*") return { ...row };
              const fields = state.columns
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const out = {};
              for (const f of fields) out[f] = row[f];
              return out;
            },
            async _exec() {
              if (state.mode === "update") {
                const hits = builder._applyFilters();
                for (const h of hits) Object.assign(h, state.patch);
                return { data: hits.map((h) => builder._pick(h)), error: null };
              }
              if (state.mode === "insert") {
                const created = {
                  id: "11111111-1111-4111-8111-111111111199",
                  created_at: new Date().toISOString(),
                  ...state.patch,
                };
                dbRows.push(created);
                return { data: [builder._pick(created)], error: null };
              }
              let list = builder._applyFilters();
              if (state.orderBy) {
                const { col, ascending } = state.orderBy;
                list = [...list].sort((a, b) => {
                  const av = String(a[col] ?? "");
                  const bv = String(b[col] ?? "");
                  return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
                });
              }
              return { data: list.map((r) => builder._pick(r)), error: null };
            },
            async maybeSingle() {
              const res = await builder._exec();
              return { data: res.data[0] ?? null, error: null };
            },
            async single() {
              const res = await builder._exec();
              return { data: res.data[0] ?? null, error: null };
            },
            then(resolve, reject) {
              return builder._exec().then(resolve, reject);
            },
          };
          return builder;
        },
      };
    }

    const sharedStubs = {
      "@/lib/api/rate-limit": rateLimit,
      "@/lib/api/validation": apiValidation,
      "@/lib/auth/session": {
        requireOrganizationMember: mockAuthSession,
      },
      "@/lib/supabase/server": {
        createClient: async () => createLocationsClient(),
      },
    };
    const locationsRoute = loadRepoTsModule("app/api/locations/route.ts", sharedStubs);
    const qrRotateRoute = loadRepoTsModule("app/api/locations/[id]/qr/route.ts", sharedStubs);
    const qrResolveRoute = loadRepoTsModule("app/api/locations/qr/[token]/route.ts", sharedStubs);

    // Admin GET returns qr_token; Reporter/Technician GET omits qr_token
    currentRole = "admin";
    const adminListRes = await locationsRoute.GET(
      new Request("https://fixflow.example.com/api/locations")
    );
    assert.equal(adminListRes.status, 200);
    assert.equal(adminListRes.body.locations[0].qr_token !== undefined, true);

    for (const nonAdminRole of ["reporter", "technician"]) {
      currentRole = nonAdminRole;
      currentUserId = `${nonAdminRole}-1`;
      const memberListRes = await locationsRoute.GET(
        new Request("https://fixflow.example.com/api/locations")
      );
      assert.equal(memberListRes.status, 200);
      for (const loc of memberListRes.body.locations) {
        assert.equal(
          Object.hasOwn(loc, "qr_token"),
          false,
          `${nonAdminRole} must never receive qr_token from GET /api/locations`
        );
      }

      const forbiddenCreate = await locationsRoute.POST(
        new Request("https://fixflow.example.com/api/locations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Unauthorized Room" }),
        })
      );
      assert.equal(forbiddenCreate.status, 403);

      const forbiddenRotate = await qrRotateRoute.POST(
        new Request(`https://fixflow.example.com/api/locations/${loc1Id}/qr`, {
          method: "POST",
        }),
        { params: Promise.resolve({ id: loc1Id }) }
      );
      assert.equal(forbiddenRotate.status, 403);
    }

    // Old token works before rotation, fails after Admin rotates token, new token resolves 200
    currentRole = "reporter";
    const preRotateLookup = await qrResolveRoute.GET(
      new Request(`https://fixflow.example.com/api/locations/qr/${tokenLoc1}`),
      { params: Promise.resolve({ token: tokenLoc1 }) }
    );
    assert.equal(preRotateLookup.status, 200);
    assert.equal(preRotateLookup.body.location.id, loc1Id);

    currentRole = "admin";
    currentUserId = "admin-user-1";
    const rotateRes = await qrRotateRoute.POST(
      new Request(`https://fixflow.example.com/api/locations/${loc1Id}/qr`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: loc1Id }) }
    );
    assert.equal(rotateRes.status, 200);
    const rotatedToken = rotateRes.body.qrToken;
    assert.ok(qrHelper.QR_TOKEN_REGEX.test(rotatedToken));
    assert.notEqual(rotatedToken, tokenLoc1);
    assert.equal(rotateRes.body.qrPath, `/qr/${rotatedToken}`);

    // Inactive location cannot have QR rotated
    const inactiveRotateRes = await qrRotateRoute.POST(
      new Request(`https://fixflow.example.com/api/locations/${locInactiveId}/qr`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: locInactiveId }) }
    );
    assert.equal(inactiveRotateRes.status, 404);

    // Old QR token is now invalid (404), new QR token works (200)
    currentRole = "reporter";
    const oldTokenAfterRotate = await qrResolveRoute.GET(
      new Request(`https://fixflow.example.com/api/locations/qr/${tokenLoc1}`),
      { params: Promise.resolve({ token: tokenLoc1 }) }
    );
    assert.equal(oldTokenAfterRotate.status, 404);

    const newTokenAfterRotate = await qrResolveRoute.GET(
      new Request(`https://fixflow.example.com/api/locations/qr/${rotatedToken}`),
      { params: Promise.resolve({ token: rotatedToken }) }
    );
    assert.equal(newTokenAfterRotate.status, 200);
    assert.equal(newTokenAfterRotate.body.location.id, loc1Id);
  }

  // 13. Step 3: QR-based automatic complaint location selection, read-only lock, source="qr", and RBAC/security validation
  {
    const orgA = "11111111-1111-4111-8111-111111111111";
    const orgB = "22222222-2222-4222-8222-222222222222";
    const locA1Id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const locA2Id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
    const locAInactiveId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
    const locB1Id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const tokenA1 = "qr_token_org_a_loc1_1234567890abcdef";
    const tokenA1RotatedNew = "qr_token_org_a_loc1_rotated_abcdef1234";
    const tokenAInactive = "qr_token_org_a_inactive_1234567890ab";
    const tokenB1 = "qr_token_org_b_loc1_1234567890abcdef";
    const deptPlumbingId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";

    const mockLocations = [
      {
        id: locA1Id,
        organization_id: orgA,
        name: "North Wing Lab",
        building: "Science Building",
        floor: "2",
        room_code: "SB-201",
        qr_token: tokenA1,
        is_active: true,
      },
      {
        id: locA2Id,
        organization_id: orgA,
        name: "Main Atrium",
        building: "Central Block",
        floor: "G",
        room_code: "CB-001",
        qr_token: "qr_token_org_a_loc2_1234567890abcdef",
        is_active: true,
      },
      {
        id: locAInactiveId,
        organization_id: orgA,
        name: "Decommissioned Boiler",
        building: "Utility",
        floor: "B1",
        room_code: "UT-01",
        qr_token: tokenAInactive,
        is_active: false,
      },
      {
        id: locB1Id,
        organization_id: orgB,
        name: "Org B Server Room",
        building: "Tower B",
        floor: "4",
        room_code: "TB-401",
        qr_token: tokenB1,
        is_active: true,
      },
    ];
    const mockDepartments = [
      {
        id: deptPlumbingId,
        organization_id: orgA,
        name: "Plumbing Maintenance",
        code: "PLB",
        is_active: true,
      },
    ];
    const insertedComplaints = [];
    const insertedUpdates = [];
    let currentMember = {
      userId: "reporter-org-a",
      role: "reporter",
      organization_id: orgA,
    };

    function createStep3Client() {
      return {
        from(table) {
          const state = {
            mode: "select",
            payload: null,
            filters: {},
          };
          const builder = {
            select() {
              if (state.mode !== "insert") state.mode = "select";
              return builder;
            },
            insert(row) {
              state.mode = "insert";
              state.payload = row;
              return builder;
            },
            eq(col, val) {
              state.filters[col] = val;
              return builder;
            },
            order() {
              return builder;
            },
            async _run() {
              if (state.mode === "insert") {
                if (table === "complaints") {
                  const row = {
                    id: `complaint-${insertedComplaints.length + 1}`,
                    ticket_code: `FF-900${insertedComplaints.length + 1}`,
                    ...state.payload,
                  };
                  insertedComplaints.push(row);
                  return { data: row, error: null };
                }
                if (table === "complaint_updates") {
                  insertedUpdates.push(state.payload);
                  return { data: state.payload, error: null };
                }
                return { data: null, error: null };
              }
              if (table === "locations") {
                const hit = mockLocations.filter((row) =>
                  Object.entries(state.filters).every(([k, v]) => row[k] === v)
                );
                return { data: hit, error: null };
              }
              if (table === "departments") {
                const hit = mockDepartments.filter((row) =>
                  Object.entries(state.filters).every(([k, v]) => row[k] === v)
                );
                return { data: hit, error: null };
              }
              return { data: [], error: null };
            },
            async maybeSingle() {
              const res = await builder._run();
              return {
                data: Array.isArray(res.data) ? (res.data[0] ?? null) : res.data,
                error: null,
              };
            },
            async single() {
              const res = await builder._run();
              return {
                data: Array.isArray(res.data) ? (res.data[0] ?? null) : res.data,
                error: null,
              };
            },
          };
          return builder;
        },
      };
    }

    const step3Stubs = {
      "next/server": {
        after: () => {},
        NextResponse: {
          json(body, init = {}) {
            return {
              status: init.status ?? 200,
              body,
              headers: new Map(),
            };
          },
        },
      },
      "@/lib/api/rate-limit": rateLimit,
      "@/lib/api/validation": apiValidation,
      "@/lib/auth/session": {
        requireOrganizationMember: async () => ({
          ok: true,
          context: {
            userId: currentMember.userId,
            email: "reporter@example.test",
            profile: {
              organization_id: currentMember.organization_id,
              role: currentMember.role,
            },
          },
        }),
      },
      "@/lib/complaints/department-mapper": {
        resolveDepartmentForCategory: async () => deptPlumbingId,
      },
      "@/lib/email/outbox-worker": {
        processEmailOutboxBatch: async () => ({ processed: 0 }),
      },
      "@/lib/qr/qrcode": loadRepoTsModule("lib/qr/qrcode.ts"),
      "@/lib/supabase/server": {
        createClient: async () => createStep3Client(),
      },
    };

    const complaintsDashboard = loadRepoTsModule("lib/dashboard/complaints.ts", step3Stubs);
    const complaintsRoute = loadRepoTsModule("app/api/complaints/route.ts", step3Stubs);

    // Token preservation across login redirect targets
    assert.equal(
      inviteLinks.sanitizeNextPath(`/dashboard/reporter/report?qr=${encodeURIComponent(tokenA1)}`),
      `/dashboard/reporter/report?qr=${encodeURIComponent(tokenA1)}`
    );

    // Server preselection helper resolves active org location, hides inactive & cross-org locations
    const resolvedPreselect = await complaintsDashboard.resolveActiveQrLocationForOrganization(
      orgA,
      tokenA1
    );
    assert.equal(resolvedPreselect.ok, true);
    assert.equal(resolvedPreselect.location.id, locA1Id);
    assert.equal(resolvedPreselect.location.name, "North Wing Lab");
    assert.equal(resolvedPreselect.location.building, "Science Building");
    assert.equal(resolvedPreselect.location.floor, "2");
    assert.equal(resolvedPreselect.location.roomCode, "SB-201");

    assert.equal(
      (await complaintsDashboard.resolveActiveQrLocationForOrganization(orgA, "short")).ok,
      false
    );
    assert.equal(
      (await complaintsDashboard.resolveActiveQrLocationForOrganization(orgA, tokenAInactive)).ok,
      false
    );
    assert.equal(
      (await complaintsDashboard.resolveActiveQrLocationForOrganization(orgA, tokenB1)).ok,
      false
    );

    // Valid QR complaint submission (Reporter) resolves location server-side and stores source="qr"
    const qrSubmitRes = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Leaking sink pipe in North Lab",
          description: "Water pooling under the lab bench sink near SB-201.",
          category: "plumbing",
          priority: "high",
          source: "qr",
          qrToken: tokenA1,
        }),
      })
    );
    assert.equal(qrSubmitRes.status, 201);
    assert.equal(qrSubmitRes.body.complaint.location_id, locA1Id);
    assert.equal(qrSubmitRes.body.complaint.organization_id, orgA);
    assert.equal(qrSubmitRes.body.complaint.source, "qr");
    assert.equal(qrSubmitRes.body.complaint.department_id, deptPlumbingId);
    assert.ok(qrSubmitRes.body.classification?.category);

    // Manual complaint submission without QR continues working with source="web"
    const manualSubmitRes = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Hallway ceiling bulb flickering",
          description: "Main corridor lighting flickers continuously on ground floor.",
          category: "electrical",
          priority: "medium",
          locationId: locA2Id,
          source: "web",
        }),
      })
    );
    assert.equal(manualSubmitRes.status, 201);
    assert.equal(manualSubmitRes.body.complaint.location_id, locA2Id);
    assert.equal(manualSubmitRes.body.complaint.source, "web");

    // Client locationId tampering mismatch with QR token rejected (400)
    const tamperedLocRes = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Tampered location test",
          description: "Trying to swap locationId while claiming another QR.",
          source: "qr",
          qrToken: tokenA1,
          locationId: locA2Id,
        }),
      })
    );
    assert.equal(tamperedLocRes.status, 400);

    // Spoofing source="qr" without qrToken, or sending qrToken with source="web", rejected (400)
    const spoofedSourceRes = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Spoofed QR source test",
          description: "Missing QR token when claiming source qr.",
          locationId: locA1Id,
          source: "qr",
        }),
      })
    );
    assert.equal(spoofedSourceRes.status, 400);

    const mismatchedSourceRes = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Mismatched QR source test",
          description: "Passing qrToken with web source should fail.",
          source: "web",
          qrToken: tokenA1,
        }),
      })
    );
    assert.equal(mismatchedSourceRes.status, 400);

    // Simulate token rotation: old QR token fails at submission time (404), even if client held old locationId!
    mockLocations[0].qr_token = tokenA1RotatedNew;
    const staleRotatedSubmit = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Stale rotated QR test",
          description: "Submitting with rotated QR token must fail closed.",
          locationId: locA1Id,
          source: "qr",
          qrToken: tokenA1,
        }),
      })
    );
    assert.equal(staleRotatedSubmit.status, 404);

    // Inactive location QR submission rejected (404)
    const inactiveQrSubmit = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Inactive QR location test",
          description: "Submitting for deactivated QR location must fail.",
          locationId: locAInactiveId,
          source: "qr",
          qrToken: tokenAInactive,
        }),
      })
    );
    assert.equal(inactiveQrSubmit.status, 404);

    // Cross-organization QR submission rejected (404)
    const crossOrgQrSubmit = await complaintsRoute.POST(
      new Request("https://fixflow.example.test/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Cross org QR test",
          description: "Submitting another organization QR token must fail.",
          locationId: locB1Id,
          source: "qr",
          qrToken: tokenB1,
        }),
      })
    );
    assert.equal(crossOrgQrSubmit.status, 404);

    // Non-reporter (admin & technician) QR submissions rejected (403)
    for (const nonReporterRole of ["admin", "technician"]) {
      currentMember = {
        userId: `${nonReporterRole}-org-a`,
        role: nonReporterRole,
        organization_id: orgA,
      };
      const nonReporterQrRes = await complaintsRoute.POST(
        new Request("https://fixflow.example.test/api/complaints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Role escalation QR test",
            description: "Admin or technician must not submit QR complaints.",
            source: "qr",
            qrToken: tokenA1RotatedNew,
          }),
        })
      );
      assert.equal(nonReporterQrRes.status, 403);
    }

    // Verify UI wiring: /qr/[token] Report an Issue button, report page role gate, read-only lock, AI & attachments intact
    const resolverSrc = fs.readFileSync(
      path.join(WEB_ROOT, "components/complaints/qr-scan-resolver.tsx"),
      "utf8"
    );
    assert.ok(resolverSrc.includes("Report an Issue"));
    assert.ok(resolverSrc.includes("/dashboard/reporter/report?qr=${encodeURIComponent(cleanToken)}"));

    const reportPageSrc = fs.readFileSync(
      path.join(WEB_ROOT, "app/dashboard/reporter/report/page.tsx"),
      "utf8"
    );
    assert.ok(reportPageSrc.includes('requireRoleDashboardSession("reporter", nextPath)'));
    assert.ok(reportPageSrc.includes("resolveActiveQrLocationForOrganization"));

    const reportFormSrc = fs.readFileSync(
      path.join(WEB_ROOT, "components/complaints/report-complaint-form.tsx"),
      "utf8"
    );
    assert.ok(reportFormSrc.includes('aria-readonly="true"'));
    assert.ok(reportFormSrc.includes("Locked from QR scan"));
    assert.ok(reportFormSrc.includes("/api/ai/classify"));
    assert.ok(reportFormSrc.includes("/attachments/upload-url"));
  }

  console.log("[PASS] Unit suite: CSV, UTC dates, email XSS, rate limit, Bearer parser, AI intelligence, invites, preferences, outbox reliability, APP_BASE_URL, QR entry flow, QR generation/printing, and QR complaint submission");
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close(() => reject(new Error("Could not acquire free port")));
        return;
      }
      const { port } = addr;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

async function waitForHealth(baseUrl, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        return;
      }
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for next start /api/health");
}

async function runHttpChecks() {
  const nextBuildMarker = path.join(WEB_ROOT, ".next", "BUILD_ID");
  assert.ok(
    fs.existsSync(nextBuildMarker),
    "Missing .next production build. Run `npm run build` before `npm run qa`."
  );

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const nextBin = path.join(WEB_ROOT, "node_modules", "next", "dist", "bin", "next");

  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: WEB_ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderrLog = "";
  // Drain stdout so Next.js cannot block on an unread pipe buffer.
  child.stdout.resume();
  child.stderr.on("data", (chunk) => {
    stderrLog += chunk.toString();
  });

  async function stopChildProcess() {
    if (child.exitCode !== null || child.signalCode !== null) {
      return;
    }

    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(forceTimer);
        child.stdout.destroy();
        child.stderr.destroy();
        resolve();
      };

      child.once("close", finish);
      child.once("error", finish);

      try {
        child.kill("SIGTERM");
      } catch {
        finish();
        return;
      }

      const forceTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // Process already exited
        }
        finish();
      }, 3_000);
    });
  }

  try {
    await waitForHealth(baseUrl);

    // Public routes
    for (const p of ["/", "/login", "/signup"]) {
      const res = await fetch(`${baseUrl}${p}`, { redirect: "manual" });
      assert.equal(res.status, 200, `Expected 200 on ${p}, got ${res.status}`);
    }

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.service, "fixflow-api");
    assert.equal(healthJson.status, "ok");

    // Protected UI routes must redirect unauthenticated users to /login (preserving invite next path)
    const testInviteToken = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const inviteOnboardingRes = await fetch(
      `${baseUrl}/onboarding?invite=${testInviteToken}`,
      { redirect: "manual" }
    );
    assert.ok(
      inviteOnboardingRes.status === 307 || inviteOnboardingRes.status === 302,
      `Expected redirect on /onboarding?invite=..., got ${inviteOnboardingRes.status}`
    );
    const inviteLoginLocation = inviteOnboardingRes.headers.get("location") ?? "";
    assert.equal(
      inviteLoginLocation,
      `/login?next=${encodeURIComponent(`/onboarding?invite=${testInviteToken}`)}`
    );

    const preservedLoginRes = await fetch(`${baseUrl}${inviteLoginLocation}`);
    assert.equal(preservedLoginRes.status, 200);

    const preservedSignupRes = await fetch(
      `${baseUrl}/signup?next=${encodeURIComponent(`/onboarding?invite=${testInviteToken}`)}`
    );
    assert.equal(preservedSignupRes.status, 200);

    for (const aliasPath of [
      `/invite/${testInviteToken}`,
      `/invite?invite=${testInviteToken}`,
      `/invite?token=${testInviteToken}`,
    ]) {
      const aliasRes = await fetch(`${baseUrl}${aliasPath}`, { redirect: "manual" });
      assert.ok(
        aliasRes.status === 307 || aliasRes.status === 302,
        `Expected redirect (not 404) on ${aliasPath}, got ${aliasRes.status}`
      );
      const aliasLoc = aliasRes.headers.get("location") ?? "";
      assert.ok(
        aliasLoc.endsWith(`/onboarding?invite=${testInviteToken}`),
        `Expected ${aliasPath} to redirect to /onboarding?invite=..., got ${aliasLoc}`
      );
    }

    // Unauthenticated /qr/[token] must redirect to /login preserving the full QR destination
    const testQrToken = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718";
    const qrRedirectRes = await fetch(`${baseUrl}/qr/${testQrToken}`, {
      redirect: "manual",
    });
    assert.ok(
      qrRedirectRes.status === 307 || qrRedirectRes.status === 302,
      `Expected redirect on unauthenticated /qr/[token], got ${qrRedirectRes.status}`
    );
    const qrLoginLocation = qrRedirectRes.headers.get("location") ?? "";
    assert.equal(
      qrLoginLocation,
      `/login?next=${encodeURIComponent(`/qr/${testQrToken}`)}`
    );
    const qrLoginPageRes = await fetch(`${baseUrl}${qrLoginLocation}`);
    assert.equal(qrLoginPageRes.status, 200);

    // Direct unauthenticated /dashboard/reporter/report?qr=<token> also preserves full query in ?next=
    const reportQrRedirectRes = await fetch(
      `${baseUrl}/dashboard/reporter/report?qr=${encodeURIComponent(testQrToken)}`,
      { redirect: "manual" }
    );
    assert.ok(
      reportQrRedirectRes.status === 307 || reportQrRedirectRes.status === 302,
      `Expected redirect on unauthenticated /dashboard/reporter/report?qr=..., got ${reportQrRedirectRes.status}`
    );
    assert.equal(
      reportQrRedirectRes.headers.get("location") ?? "",
      `/login?next=${encodeURIComponent(`/dashboard/reporter/report?qr=${testQrToken}`)}`
    );

    for (const p of [
      "/dashboard",
      "/dashboard/admin",
      "/dashboard/admin/analytics",
      "/dashboard/admin/audit-logs",
      "/dashboard/admin/members",
      "/dashboard/admin/settings",
      "/dashboard/reporter",
      "/dashboard/technician",
      "/dashboard/notifications",
      "/dashboard/notifications/preferences",
      "/onboarding",
    ]) {
      const res = await fetch(`${baseUrl}${p}`, { redirect: "manual" });
      assert.ok(
        res.status === 307 || res.status === 302,
        `Expected redirect on unauthenticated ${p}, got ${res.status}`
      );
      const location = res.headers.get("location") ?? "";
      assert.ok(
        location.startsWith("/login"),
        `Expected ${p} redirect to /login, got ${location}`
      );
    }

    // Protected API routes must return 401 when unauthenticated
    const protectedEndpoints = [
      ["GET", "/api/complaints"],
      ["POST", "/api/complaints"],
      ["GET", "/api/assignments"],
      ["POST", "/api/ai/classify"],
      ["POST", "/api/ai/duplicates"],
      ["POST", "/api/ai/complaints/11111111-1111-4111-8111-111111111111/summary"],
      ["GET", "/api/ai/insights"],
      ["GET", "/api/analytics/summary"],
      ["GET", "/api/analytics/export"],
      ["GET", "/api/notifications"],
      ["GET", "/api/notifications/preferences"],
      ["PATCH", "/api/notifications/preferences"],
      ["POST", "/api/notifications/outbox/process"],
      ["POST", "/api/notifications/sla-sweep"],
      ["GET", "/api/admin/audit-logs"],
      ["GET", "/api/admin/members"],
      ["GET", "/api/organization/settings"],
      ["PATCH", "/api/organization/settings"],
      ["GET", "/api/locations"],
      ["GET", "/api/locations/qr/a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718"],
      ["POST", "/api/locations/11111111-1111-4111-8111-111111111111/qr"],
      ["GET", "/api/invites"],
      ["POST", "/api/invites/accept"],
      ["DELETE", "/api/invites/11111111-1111-4111-8111-111111111111"],
    ];

    for (const [method, endpoint] of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: method === "GET" ? {} : { "content-type": "application/json" },
        body: method === "GET" ? undefined : "{}",
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 on unauthenticated ${method} ${endpoint}, got ${res.status}`
      );
    }

    // Malformed / invalid Bearer token checks on mobile-enabled API routes (including mixed cookie + invalid Bearer)
    for (const authHeader of [
      "Basic dXNlcjpwYXNz",
      "Bearer",
      "Bearer invalid.jwt.token",
    ]) {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        headers: {
          authorization: authHeader,
          cookie: "sb-bkcwzfrewebwmpvpjfxm-auth-token=stale-or-cookie-session",
        },
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 on invalid Authorization header "${authHeader}", got ${res.status}`
      );
    }

    // Signout origin CSRF protection
    const forgedSignout = await fetch(`${baseUrl}/auth/signout`, {
      method: "POST",
      headers: {
        origin: "https://evil.example",
      },
    });
    assert.equal(forgedSignout.status, 403, "Cross-origin POST /auth/signout must be rejected");

    // Verify no server secrets appear in compiled Next.js static client bundles
    const staticChunksDir = path.join(WEB_ROOT, ".next", "static", "chunks");
    assert.ok(fs.existsSync(staticChunksDir), "Missing .next/static/chunks directory");
    const secretPatterns = [
      { label: "SUPABASE_SECRET_KEY", pattern: /SUPABASE_SECRET_KEY/ },
      { label: "SUPABASE_SERVICE_ROLE_KEY", pattern: /SUPABASE_SERVICE_ROLE_KEY/ },
      { label: "RESEND_API_KEY=", pattern: /RESEND_API_KEY=/ },
      { label: "GEMINI_API_KEY", pattern: /GEMINI_API_KEY/ },
      { label: "CRON_SECRET", pattern: /CRON_SECRET/ },
      { label: "sb_secret_<key>", pattern: /sb_secret_[A-Za-z0-9_-]{8,}/ },
      { label: "AIzaSy<key>", pattern: /AIzaSy[A-Za-z0-9_-]{16,}/ },
    ];
    const checkBundleDir = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          checkBundleDir(full);
        } else if (entry.name.endsWith(".js")) {
          const content = fs.readFileSync(full, "utf8");
          for (const { label, pattern } of secretPatterns) {
            assert.ok(
              !pattern.test(content),
              `Client chunk ${entry.name} unexpectedly matched secret pattern "${label}"`
            );
          }
        }
      }
    };
    checkBundleDir(staticChunksDir);

    console.log(
      `[PASS] Live HTTP suite (${protectedEndpoints.length} API auth guards, 3 malformed/invalid Bearer checks, 11 UI redirects, client bundle secret scan, health & CSRF checks)`
    );
  } catch (err) {
    if (stderrLog) {
      console.error("Next.js stderr:", stderrLog);
    }
    throw err;
  } finally {
    await stopChildProcess();
  }
}

async function main() {
  await runUnitChecks();
  if (!process.argv.includes("--unit-only")) {
    await runHttpChecks();
  }
}

main().catch((err) => {
  console.error("[FAIL] QA verification failed:", err);
  process.exit(1);
});
