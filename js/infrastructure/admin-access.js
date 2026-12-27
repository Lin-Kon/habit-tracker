/* admin-access.js: Single swappable authorization seam for Admin Console access.
   Lives in infrastructure/ because Phase 1 reads browser query params and localStorage.
   Phase 2 (when real auth ships): replace canAccessAdmin() with a verified role claim
   and enforce limits server-side. Client-side checks are UX guardrails only. */

const DEV_FLAG_KEY = "lifeos_admin_dev";

export function hasAdminQueryFlag() {
  if (typeof window === "undefined") { return false; }
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("admin") === "1";
  } catch {
    return false;
  }
}

export function isAdminDevMode() {
  if (typeof localStorage === "undefined") { return false; }
  try {
    return localStorage.getItem(DEV_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAdminDevMode(enabled) {
  if (typeof localStorage === "undefined") { return false; }
  try {
    if (enabled) {
      localStorage.setItem(DEV_FLAG_KEY, "1");
    } else {
      localStorage.removeItem(DEV_FLAG_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export function canAccessAdmin() {
  return hasAdminQueryFlag() || isAdminDevMode();
}
