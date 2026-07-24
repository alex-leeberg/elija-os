/**
 * Server function for the dev auth bypass. Returns the dev test parent's
 * credentials so the client can `signInWithPassword`.
 *
 * Host-gated server-side: throws if called from a production hostname.
 * The `dev_test_credentials` table has deny-all RLS, so without the
 * service-role client this fn cannot leak data.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { ensureDevTestParent } from "@/server/devTestParent.server";
import { isDevSandboxHost } from "@/lib/devSandbox/devSandboxConstants";

export const getDevTestParentCredentialsFn = createServerFn({ method: "POST" }).handler(
  async () => {
    const request = getRequest();
    const host = new URL(request.url).hostname;
    if (!isDevSandboxHost(host)) {
      throw new Error("dev-bypass-not-allowed-on-this-host");
    }
    const creds = await ensureDevTestParent();
    return { email: creds.email, password: creds.password };
  },
);
