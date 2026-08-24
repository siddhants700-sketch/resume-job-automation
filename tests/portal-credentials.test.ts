import assert from "node:assert/strict";
import test from "node:test";
import { userOwnedPortalAlias } from "../src/lib/portal-credentials";

test("portal aliases remain inside the user's Gmail inbox", () => {
  const alias = userOwnedPortalAlias("Siddhants700@gmail.com", "Colgate-Palmolive", "career4.successfactors.com");
  assert.match(alias, /^siddhants700\+careerpilot-colgate-palmolive-[a-f0-9]{6}@gmail\.com$/);
  assert.equal(alias, userOwnedPortalAlias("siddhants700@gmail.com", "Colgate-Palmolive", "career4.successfactors.com"));
});

test("regional portal aliases stay stable while remaining separate from the main employer login", () => {
  const primary = userOwnedPortalAlias("siddhants700@gmail.com", "Colgate-Palmolive", "career4.successfactors.com");
  const singapore = userOwnedPortalAlias(
    "siddhants700@gmail.com",
    "Colgate-Palmolive",
    "career4.successfactors.com",
    "career4.successfactors.com|company=colgate|singapore"
  );
  assert.notEqual(singapore, primary);
  assert.equal(
    singapore,
    userOwnedPortalAlias(
      "siddhants700@gmail.com",
      "Colgate-Palmolive",
      "career4.successfactors.com",
      "career4.successfactors.com|company=colgate|singapore"
    )
  );
});

test("dot aliases stay inside Gmail inboxes for portals that reject plus aliases", () => {
  const alias = userOwnedPortalAlias(
    "siddhants700@gmail.com",
    "Deloitte Australia",
    "career10.successfactors.com",
    "manager-control-assurance-it-audit-brisbane",
    { style: "dot" }
  );
  assert.match(alias, /^[a-z0-9.]+@gmail\.com$/);
  assert.doesNotMatch(alias, /\+/);
  assert.equal(alias.split("@")[0].replace(/\./g, ""), "siddhants700");
  assert.equal(
    alias,
    userOwnedPortalAlias(
      "siddhants700@gmail.com",
      "Deloitte Australia",
      "career10.successfactors.com",
      "manager-control-assurance-it-audit-brisbane",
      { style: "dot" }
    )
  );
});

test("portal aliases are not fabricated for providers without a known alias contract", () => {
  assert.equal(userOwnedPortalAlias("candidate@example.com", "Example", "jobs.example.com"), "");
});
