import { createServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { chromium } from "playwright";
import { runPortalAdapter } from "./adapters.mjs";

const port = Number(process.env.PORT || 8080);
const runnerToken = process.env.RUNNER_TOKEN || process.env.AUTOPILOT_RUNNER_TOKEN || "";
const callbackToken = process.env.CAREERPILOT_CALLBACK_TOKEN || process.env.AUTOPILOT_RUNNER_TOKEN || runnerToken;
const runnerMode = process.env.RUNNER_MODE || "browser_assist";
const maxJobsPerBatch = Number(process.env.MAX_JOBS_PER_BATCH || 30);
const runs = new Map();

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json" });
  response.end(JSON.stringify(payload));
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function authorize(request) {
  if (!runnerToken) {
    return { ok: false, statusCode: 503, message: "RUNNER_TOKEN is not configured on this service." };
  }
  const header = request.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token || !constantTimeEqual(token, runnerToken)) {
    return { ok: false, statusCode: 401, message: "Unauthorized runner request." };
  }
  return { ok: true };
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 20_000_000) {
        request.destroy();
        reject(new Error("Request body too large"));
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

function callbackUrlFromBatch(batch) {
  if (typeof batch.callbackUrl === "string" && batch.callbackUrl.trim()) return batch.callbackUrl.trim();
  if (process.env.CAREERPILOT_CALLBACK_URL) return process.env.CAREERPILOT_CALLBACK_URL;
  if (process.env.APP_URL) return `${process.env.APP_URL.replace(/\/+$/, "")}/api/autopilot/runner-callback`;
  return "";
}

async function postCallback(batch, payload) {
  const callbackUrl = callbackUrlFromBatch(batch);
  if (!callbackUrl) {
    return { status: "skipped", reason: "No CareerPilot callback URL configured." };
  }
  const batchCallbackToken = typeof batch.callbackToken === "string" && batch.callbackToken.trim()
    ? batch.callbackToken.trim()
    : callbackToken;

  const response = await fetch(callbackUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(batchCallbackToken ? { Authorization: `Bearer ${batchCallbackToken}` } : {})
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`CareerPilot callback failed. ${details}`.trim());
  }
  console.log("runner.callback.sent", {
    runId: payload.runId,
    applicationId: payload.applicationId,
    jobId: payload.jobId,
    status: payload.status
  });
  return response.json().catch(() => ({ ok: true }));
}

function visibleText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function detectPortal(job) {
  const text = `${job.method || ""} ${job.url || ""}`.toLowerCase();
  if (text.includes("linkedin")) return "linkedin";
  if (text.includes("workday") || text.includes("myworkdayjobs")) return "workday";
  if (text.includes("greenhouse")) return "greenhouse";
  if (text.includes("lever")) return "lever";
  return "company_portal";
}

async function inspectJobPage(job) {
  if (!job.url) {
    return {
      status: "needs_user_info",
      message: "No job URL was provided for this application.",
      evidence: { portal: detectPortal(job) }
    };
  }

  if (runnerMode === "dry_run") {
    return {
      status: "needs_user_info",
      message: "Runner received the job in dry-run mode. Switch RUNNER_MODE to browser_assist to inspect job portals.",
      evidence: { portal: detectPortal(job), url: job.url }
    };
  }

  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-dev-shm-usage", "--no-sandbox"]
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1365, height: 900 },
      userAgent: "CareerPilotRunner/0.1 (+https://resumebuild.store)"
    });
    await page.goto(job.url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForTimeout(1500);

    const portal = detectPortal(job);
    const title = await page.title().catch(() => "");
    const result = await runPortalAdapter(page, job, portal);
    return {
      ...result,
      evidence: {
        portal,
        title: visibleText(title),
        reachedUrl: page.url(),
        ...(result.evidence || {})
      }
    };
  } finally {
    await browser.close();
  }
}

async function processJob(batch, runId, job, index) {
  const applicationId = job.applicationId;
  try {
    const result = await inspectJobPage(job);
    await postCallback(batch, {
      runId,
      applicationId,
      jobId: job.id,
      status: result.status,
      message: result.message,
      confirmationNumber: result.confirmationNumber,
      evidence: result.evidence,
      filledAnswers: [...(job.fallbackAnswers || []), ...(Array.isArray(result.evidence?.filledFields) ? result.evidence.filledFields : [])]
    });
    console.log("runner.job.result", {
      runId,
      applicationId,
      jobId: job.id,
      title: job.title,
      company: job.company,
      status: result.status
    });
    return { index, applicationId, jobId: job.id, ...result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Runner failed while inspecting this job.";
    console.error("runner.job.failed", {
      runId,
      applicationId,
      jobId: job.id,
      title: job.title,
      company: job.company,
      message
    });
    await postCallback(batch, {
      runId,
      applicationId,
      jobId: job.id,
      status: "failed",
      message,
      evidence: { portal: detectPortal(job), url: job.url }
    }).catch(() => null);
    return {
      index,
      applicationId,
      jobId: job.id,
      status: "failed",
      message
    };
  }
}

async function processBatch(runId, batch) {
  const run = runs.get(runId);
  if (!run) return;
  if (run.stopRequested) {
    run.status = "stopped";
    run.completedAt = new Date().toISOString();
    run.message = "Batch stopped before the runner opened the first job.";
    console.log("runner.batch.stopped", { runId, jobCount: batch.jobs.length, completed: run.results.length });
    return;
  }
  run.status = "running";
  run.startedAt = new Date().toISOString();
  console.log("runner.batch.started", { runId, jobCount: batch.jobs.length, mode: runnerMode });

  for (const [index, job] of batch.jobs.entries()) {
    if (run.stopRequested) {
      run.status = "stopped";
      run.completedAt = new Date().toISOString();
      run.message = "Batch stopped. The runner will not open another job from this run.";
      console.log("runner.batch.stopped", { runId, jobCount: batch.jobs.length, completed: run.results.length });
      return;
    }
    run.results.push(await processJob(batch, runId, job, index));
  }

  run.status = run.stopRequested ? "stopped" : "complete";
  run.completedAt = new Date().toISOString();
  console.log("runner.batch.complete", {
    runId,
    jobCount: batch.jobs.length,
    submitted: run.results.filter((result) => result.status === "submitted").length,
    needsUserInfo: run.results.filter((result) => result.status === "needs_user_info").length,
    failed: run.results.filter((result) => result.status === "failed").length
  });
}

function validateBatch(body) {
  if (!body || typeof body !== "object") return "Missing batch body.";
  if (!Array.isArray(body.jobs)) return "Batch must include a jobs array.";
  if (!body.jobs.length) return "Batch has no jobs.";
  if (body.jobs.length > maxJobsPerBatch) return `Batch has ${body.jobs.length} jobs, but this runner allows ${maxJobsPerBatch}.`;
  return "";
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (request.method === "GET" && url.pathname === "/health") {
    return sendJson(response, 200, {
      ok: true,
      service: "careerpilot-runner",
      mode: runnerMode,
      hasToken: Boolean(runnerToken)
    });
  }

  if (request.method === "GET" && url.pathname.startsWith("/runs/")) {
    const auth = authorize(request);
    if (!auth.ok) return sendJson(response, auth.statusCode, { error: auth.message });
    const runId = url.pathname.split("/").pop();
    return sendJson(response, runs.has(runId) ? 200 : 404, runs.get(runId) || { error: "Run not found." });
  }

  if (request.method === "POST" && url.pathname.startsWith("/runs/") && url.pathname.endsWith("/stop")) {
    const auth = authorize(request);
    if (!auth.ok) return sendJson(response, auth.statusCode, { error: auth.message });
    const parts = url.pathname.split("/").filter(Boolean);
    const runId = parts[1];
    const run = runs.get(runId);
    if (!run) return sendJson(response, 404, { error: "Run not found." });
    if (run.status === "complete" || run.status === "failed" || run.status === "stopped") {
      return sendJson(response, 200, { ok: true, runId, status: run.status, message: "This run has already finished." });
    }
    run.stopRequested = true;
    run.status = run.status === "running" ? "stopping" : "stopped";
    run.stopRequestedAt = new Date().toISOString();
    run.message = "Stop requested. CareerPilot will not start another job from this run.";
    console.log("runner.batch.stop_requested", { runId, status: run.status, completed: run.results.length });
    return sendJson(response, 200, { ok: true, runId, status: run.status, message: run.message });
  }

  if (request.method === "POST" && url.pathname === "/run") {
    const auth = authorize(request);
    if (!auth.ok) return sendJson(response, auth.statusCode, { error: auth.message });

    try {
      const body = await readJson(request);
      const validationError = validateBatch(body);
      if (validationError) return sendJson(response, 400, { error: validationError });

      const runId = randomUUID();
      const run = {
        runId,
        status: "queued",
        queuedAt: new Date().toISOString(),
        jobCount: body.jobs.length,
        stopRequested: false,
        results: []
      };
      runs.set(runId, run);
      console.log("runner.batch.accepted", {
        runId,
        jobCount: body.jobs.length,
        mode: runnerMode,
        callbackUrl: callbackUrlFromBatch(body) || "missing"
      });
      setTimeout(() => processBatch(runId, body).catch((error) => {
        run.status = "failed";
        run.error = error instanceof Error ? error.message : "Batch processing failed.";
        console.error("runner.batch.failed", { runId, message: run.error });
      }), 0);

      return sendJson(response, 202, {
        status: "queued",
        runId,
        message: `Runner accepted ${body.jobs.length} job${body.jobs.length === 1 ? "" : "s"}.`
      });
    } catch (error) {
      return sendJson(response, 400, { error: error instanceof Error ? error.message : "Runner request failed." });
    }
  }

  return sendJson(response, 404, { error: "Route not found." });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`careerpilot-runner listening on ${port} in ${runnerMode} mode`);
});
