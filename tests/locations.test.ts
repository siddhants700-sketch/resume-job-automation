import assert from "node:assert/strict";
import test from "node:test";
import {
  countryFromLocation,
  countryLocationSuggestions,
  locationSuggestionsForQuery,
  normalizeLocation
} from "../src/lib/locations";

test("location suggestions include countries beyond the original short list", () => {
  const countries = countryLocationSuggestions();

  assert.ok(countries.includes("Australia"));
  assert.ok(countries.includes("France"));
  assert.ok(countries.includes("India"));
  assert.ok(countries.includes("United Arab Emirates"));
});

test("city typing returns canonical city suggestions", () => {
  assert.ok(locationSuggestionsForQuery("syd").includes("Sydney, Australia"));
  assert.ok(locationSuggestionsForQuery("mum").includes("Mumbai, India"));
  assert.ok(locationSuggestionsForQuery("par").includes("Paris, France"));
});

test("location normalization and country inference understand city aliases", () => {
  assert.equal(normalizeLocation("bangalore"), "Bengaluru, India");
  assert.equal(normalizeLocation("uae"), "United Arab Emirates");
  assert.equal(countryFromLocation("Sydney, Australia"), "Australia");
  assert.equal(countryFromLocation("Chicago, IL"), "United States");
  assert.equal(countryFromLocation("Paris"), "France");
});
