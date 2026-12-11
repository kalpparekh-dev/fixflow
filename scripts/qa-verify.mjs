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

  console.log("[PASS] Unit suite: CSV, UTC dates, email XSS, rate limit, Bearer parser, AI intelligence, invites, preferences, outbox reliability, and APP_BASE_URL validation");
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
  child.stderr.on("data", (chunk) => {
    stderrLog += chunk.toString();
  });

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
    child.kill("SIGTERM");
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
