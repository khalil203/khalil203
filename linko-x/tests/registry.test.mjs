import test from "node:test";
import assert from "node:assert/strict";
import { authorizeInvocation, getCapability, listCapabilities } from "../registry.js";

test("manifest exposes the four source projects through one catalogue", () => {
  const ids = listCapabilities().map((item) => item.id);
  assert.ok(ids.includes("jarvis.ui"));
  assert.ok(ids.includes("cloud.jobs"));
  assert.ok(ids.includes("desktop.control"));
  assert.ok(ids.includes("marketing.creator-intel"));
});

test("unknown capability is denied", () => {
  assert.deepEqual(authorizeInvocation("missing.capability"), {
    allowed: false,
    code: "UNKNOWN_CAPABILITY"
  });
});

test("JARVIS UI permits only declared permissions", () => {
  assert.equal(authorizeInvocation("jarvis.ui", {
    permissions: ["ui.read"]
  }).allowed, true);
  assert.equal(authorizeInvocation("jarvis.ui", {
    permissions: ["desktop.control"]
  }).code, "PERMISSION_NOT_DECLARED");
});

test("cloud and blocked specialist adapters cannot run prematurely", () => {
  assert.equal(authorizeInvocation("cloud.jobs", {
    permissions: ["cloud.jobs.read"]
  }).code, "ADAPTER_NOT_READY");
  assert.equal(authorizeInvocation("desktop.control", {
    permissions: ["desktop.control"], confirmed: true
  }).code, "CAPABILITY_BLOCKED");
  assert.equal(authorizeInvocation("marketing.creator-intel", {
    permissions: ["marketing.read"], confirmed: true
  }).code, "CAPABILITY_BLOCKED");
});

test("missing capability metadata returns null", () => {
  assert.equal(getCapability("does.not.exist"), null);
});
