"use client";

import { createAuthClient } from "better-auth/react";

// Leave baseURL unset so Better Auth uses the current origin. This avoids
// baking a stale or incorrect host into the browser bundle during Docker builds.
export const authClient = createAuthClient();
