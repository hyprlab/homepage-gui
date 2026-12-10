/* Restarting the Homepage container, from Settings or after an upload. */
import { api } from "./api.js";
import { toast, toastError } from "./toast.js";

export function restartHomepage() {
  return api("/api/homepage/restart", { method: "POST" })
    .then(() => toast("Homepage is restarting. Give it a few seconds."))
    .catch(toastError);
}
