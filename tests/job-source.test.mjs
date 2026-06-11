import assert from "node:assert/strict";
import test from "node:test";
import { friendlySourceLabel } from "../src/lib/job-source.mjs";

test("maps provider strings to clean site names", () => {
  assert.equal(friendlySourceLabel("LinkedIn guest jobs API"), "LinkedIn");
  assert.equal(friendlySourceLabel("LinkedIn direct public crawler"), "LinkedIn");
  assert.equal(friendlySourceLabel("RemoteOK no-key crawler"), "RemoteOK");
  assert.equal(friendlySourceLabel("Remotive no-key crawler"), "Remotive");
  assert.equal(friendlySourceLabel("The Muse no-key crawler"), "The Muse");
  assert.equal(friendlySourceLabel("SerpAPI Google Jobs"), "Google Jobs");
});

test("uses the job site name for search-provider results", () => {
  assert.equal(friendlySourceLabel("Greenhouse via Bing Web Search"), "Greenhouse");
  assert.equal(friendlySourceLabel("LinkedIn via Google Custom Search"), "LinkedIn");
  assert.equal(friendlySourceLabel("acme.com via Google Custom Search"), "acme.com");
});

test("labels sample and empty sources", () => {
  assert.equal(friendlySourceLabel("Sample Greenhouse board"), "Sample data");
  assert.equal(friendlySourceLabel("Sample compliant search"), "Sample data");
  assert.equal(friendlySourceLabel(""), "Job board");
  assert.equal(friendlySourceLabel(undefined), "Job board");
});
