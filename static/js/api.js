/* Every call to the server goes through here: the CSRF header, the
 * {"error": "..."} convention, and what happens when the session runs out. */
import { $ } from "./dom.js";
import { toast } from "./toast.js";

const csrf = $('meta[name="csrf"]');
const BAD_TOKEN = "Invalid or missing CSRF token.";

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

// api("/api/config") reads; api(url, { body }) posts JSON, or a FormData as is.
// keepalive: it gets there even if the page is being left.
export async function api(url, { method, body, keepalive = false } = {}, retried = false) {
  const { status, ok, data } = await send(url, method || (body ? "POST" : "GET"), body, keepalive);
  if (ok) return data;
  if (status === 400 && data.error === BAD_TOKEN && !retried && (await freshToken())) {
    return api(url, { method, body, keepalive }, true);
  }
  const err = new ApiError(data.error || "Something went wrong on the server.", status, data);
  if (status === 401) {
    signedOut();
    err.told = true;   // toastError() has nothing to add
  }
  throw err;
}

async function send(url, method, body, keepalive) {
  const headers = { Accept: "application/json", "X-CSRF": csrf.content };
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, { method, headers, body, keepalive });
  } catch {
    throw new ApiError("Can't reach the server. Check that the container is running.", 0, {});
  }
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

// The session ended, but the page may hold unsaved work, so it stays: signing
// in happens in another tab, and the next call here picks up its token.
function signedOut() {
  toast("You've been signed out. Your changes are still here.", {
    error: true, action: "Sign in", run: () => window.open("/login", "_blank"),
  });
}

async function freshToken() {
  const page = await fetch("/", { headers: { Accept: "text/html" } });
  if (page.redirected) return false;
  const found = $('meta[name="csrf"]', new DOMParser().parseFromString(await page.text(), "text/html"));
  if (found) csrf.content = found.content;
  return !!found;
}
