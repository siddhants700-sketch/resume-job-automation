import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { runPortalAdapter } from "./adapters.mjs";

const appUrl = (process.env.CAREERPILOT_APP_URL || process.env.APP_URL || "https://resumebuild.store").replace(/\/+$/, "");
const companionToken = process.env.CAREERPILOT_COMPANION_TOKEN || "";
const pollMs = Number(process.env.COMPANION_POLL_MS || 8000);
const batchLimit = Number(process.env.COMPANION_BATCH_LIMIT || 5);
const handoffTimeoutMs = Number(process.env.COMPANION_HANDOFF_TIMEOUT_MS || 300_000);
const userDataDir = process.env.COMPANION_PROFILE_DIR || path.join(homedir(), ".careerpilot-browser");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function fetchNextBatch(runId) {
  const url = new URL(`${appUrl}/api/autopilot/companion/jobs`);
  url.searchParams.set("limit", String(batchLimit));
  if (runId) url.searchParams.set("runId", runId);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${companionToken}` },
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "CareerPilot rejected the companion job request.");
  return data;
}

async function postCallback(callbackUrl, payload) {
  const response = await fetch(callbackUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${companionToken}`
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`CareerPilot callback failed. ${details}`.trim());
  }
  return response.json().catch(() => ({ ok: true }));
}

async function processJob(context, batch, job, index) {
  const page = await context.newPage();
  const portal = detectPortal(job);
  let keepPageOpen = false;
  const companionJob = {
    ...job,
    interactiveHandoff: true,
    handoffTimeoutMs,
    connectedAccounts: {
      ...(job.connectedAccounts || {}),
      linkedin: {
        provider: "linkedin",
        label: "Local browser session",
        status: "connected",
        method: "user_signed_in"
      }
    }
  };

  try {
    if (!job.url) throw new Error("No job URL was provided.");
    console.log(`\n[${index + 1}/${batch.jobs.length}] Opening ${job.title} at ${job.company}`);
    await page.goto(job.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForTimeout(1500);
    const title = await page.title().catch(() => "");
    const result = await runPortalAdapter(page, companionJob, portal);
    keepPageOpen = result.status !== "submitted";
    await postCallback(batch.callbackUrl, {
      runId: batch.runId,
      applicationId: job.applicationId,
      jobId: job.id,
      status: result.status,
      message: result.message,
      confirmationNumber: result.confirmationNumber,
      evidence: {
        portal,
        title: visibleText(title),
        reachedUrl: page.url(),
        companion: true,
        ...(result.evidence || {})
      },
      filledAnswers: [...(job.fallbackAnswers || []), ...(Array.isArray(result.evidence?.filledFields) ? result.evidence.filledFields : [])]
    });
    console.log(`CareerPilot result: ${result.status} - ${result.message}`);
    if (keepPageOpen) console.log("CareerPilot left this tab open so the user can review the job site.");
  } catch (error) {
    keepPageOpen = true;
    const message = error instanceof Error ? error.message : "Companion failed on this job.";
    await postCallback(batch.callbackUrl, {
      runId: batch.runId,
      applicationId: job.applicationId,
      jobId: job.id,
      status: "failed",
      message,
      evidence: { portal, companion: true, url: job.url, reachedUrl: page.url() }
    }).catch(() => null);
    console.error(`CareerPilot failed this job: ${message}`);
  } finally {
    if (!keepPageOpen) await page.close().catch(() => null);
  }
}

async function main() {
  if (!companionToken) {
    throw new Error("CAREERPILOT_COMPANION_TOKEN is required. Generate it from CareerPilot Autopilot.");
  }

  await mkdir(userDataDir, { recursive: true });
  console.log("CareerPilot Browser Companion");
  console.log(`Connected to: ${appUrl}`);
  console.log(`Browser profile: ${userDataDir}`);
  console.log("A browser window will open. Sign into LinkedIn there once, then leave this companion running.");

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1365, height: 900 },
    args: ["--disable-dev-shm-usage"]
  });

  let runId = "";
  while (true) {
    try {
      const batch = await fetchNextBatch(runId);
      runId = batch.runId || runId;
      if (!Array.isArray(batch.jobs) || !batch.jobs.length) {
        process.stdout.write(".");
        await sleep(Number(batch.pollAfterMs || pollMs));
        continue;
      }

      console.log(`\nPulled ${batch.jobs.length} approved job${batch.jobs.length === 1 ? "" : "s"} from CareerPilot. Run ${batch.runId}`);
      for (const [index, job] of batch.jobs.entries()) {
        await processJob(context, batch, job, index);
      }
    } catch (error) {
      console.error(`\nCompanion waiting after error: ${error instanceof Error ? error.message : "Unknown error"}`);
      await sleep(pollMs);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
