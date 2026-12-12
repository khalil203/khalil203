import manifest from "./capabilities.json" with { type: "json" };

const capabilities = new Map(manifest.capabilities.map((item) => [item.id, item]));

export function listCapabilities() {
  return manifest.capabilities.map((item) => ({
    ...item,
    permissions: [...item.permissions],
    actions: item.actions.map((action) => ({ ...action, permissions: [...action.permissions] }))
  }));
}

export function getCapability(id) {
  const item = capabilities.get(id);
  return item ? {
    ...item,
    permissions: [...item.permissions],
    actions: item.actions.map((action) => ({ ...action, permissions: [...action.permissions] }))
  } : null;
}

export function authorizeInvocation(id, context = {}) {
  const capability = capabilities.get(id);
  if (!capability) return { allowed: false, code: "UNKNOWN_CAPABILITY" };
  if (capability.status === "blocked") return { allowed: false, code: "CAPABILITY_BLOCKED" };
  if (capability.status !== "ready") return { allowed: false, code: "ADAPTER_NOT_READY" };

  const action = capability.actions.find((candidate) => candidate.id === context.action);
  if (!action) return { allowed: false, code: "UNKNOWN_ACTION" };

  const requested = Array.isArray(context.permissions) ? context.permissions : [];
  if (requested.length !== action.permissions.length ||
      requested.some((permission) => !capability.permissions.includes(permission)) ||
      action.permissions.some((permission) => !requested.includes(permission))) {
    return { allowed: false, code: "PERMISSION_NOT_DECLARED" };
  }
  if (action.requires_confirmation && context.confirmed !== true) {
    return { allowed: false, code: "CONFIRMATION_REQUIRED" };
  }
  return { allowed: true, code: "AUTHORIZED" };
}
