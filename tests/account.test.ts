import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultPreferences, initials, profileSchema, readPreferences } from "../lib/account";

test("profile validation trims public details and discards role changes", () => {
  assert.deepEqual(profileSchema.parse({ display_name: "  Maria Santos  ", phone: " +63 917 123 4567 ", role: "owner" }), {
    display_name: "Maria Santos", phone: "+63 917 123 4567",
  });
  for (const phone of ["hello world", "123", "555-ABCD", "1".repeat(41)]) {
    assert.equal(profileSchema.safeParse({ display_name: "Maria Santos", phone }).success, false);
  }
  assert.equal(profileSchema.safeParse({ display_name: "M", phone: "" }).success, false);
  assert.equal(profileSchema.safeParse({ display_name: "Maria", phone: "" }).success, true);
});

test("preferences recover from invalid browser data", () => {
  for (const raw of [null, "not-json", "null", '{"density":"invalid"}']) assert.deepEqual(readPreferences(raw), defaultPreferences);
  assert.deepEqual(readPreferences('{"density":"compact","motion":"reduced","contrast":"high"}'), {
    density: "compact", motion: "reduced", contrast: "high",
  });
});

test("avatar initials handle blank and Unicode names", () => {
  assert.equal(initials("  Maria   Santos  "), "MS");
  assert.equal(initials(""), "ST");
  assert.equal(initials("李 明"), "李明");
});
