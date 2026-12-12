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

test("unknown capability and action are denied", () => {
  assert.equal(authorizeInvocation("missing.capability").code, "UNKNOWN_CAPABILITY");
  assert.equal(authorizeInvocation("jarvis.ui", { action: "shell.run" }).code, "UNKNOWN_ACTION");
});

test("JARVIS UI permits only declared action permissions", () => {
  assert.equal(authorizeInvocation("jarvis.ui", {
    action: "chat.send", permissions: ["ui.read"]
  }).allowed, true);
  assert.equal(authorizeInvocation("jarvis.ui", {
    action: "chat.send", permissions: ["desktop.control"]
  }).code, "PERMISSION_NOT_DECLARED");
  assert.equal(authorizeInvocation("jarvis.ui", {
    action: "chat.send"
  }).code, "PERMISSION_NOT_DECLARED");
});

test("destructive local actions require explicit confirmation", () => {
  assert.equal(authorizeInvocation("jarvis.ui", {
    action: "task.delete", permissions: ["task.local.manage"]
  }).code, "CONFIRMATION_REQUIRED");
  assert.equal(authorizeInvocation("jarvis.ui", {
    action: "task.delete", permissions: ["task.local.manage"], confirmed: true
  }).allowed, true);
});

test("cloud shell execution and blocked specialist adapters stay disabled", () => {
  assert.equal(authorizeInvocation("cloud.jobs", {
    action: "jobs.list", permissions: ["cloud.jobs.read"]
  }).code, "CAPABILITY_BLOCKED");
  assert.equal(authorizeInvocation("desktop.control", {
    action: "desktop.execute_allowlisted", permissions: ["desktop.control"], confirmed: true
  }).code, "CAPABILITY_BLOCKED");
  assert.equal(authorizeInvocation("marketing.creator-intel", {
    action: "creators.search", permissions: ["marketing.read"]
  }).code, "CAPABILITY_BLOCKED");
});

test("missing capability metadata returns null", () => {
  assert.equal(getCapability("does.not.exist"), null);
});
