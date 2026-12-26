export async function onRequestError(
  error: unknown,
  request: Request,
  context: {
    routerKind: string;
    routePath: string;
    routeType: string;
    renderSource: string;
    revalidateReason?: string;
  },
) {
  const suppliedRequestId = request.headers.get("x-request-id");
  const requestId = suppliedRequestId && /^[A-Za-z0-9._-]{1,128}$/.test(suppliedRequestId) ? suppliedRequestId : crypto.randomUUID();
  const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown request error";
  const name = error instanceof Error ? error.name : "UnknownError";
  const digest = error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;

  console.error(JSON.stringify({
    level: "error",
    event: "next_request_error",
    requestId,
    method: request.method,
    pathname: new URL(request.url).pathname,
    route: context.routePath,
    routerKind: context.routerKind,
    routeType: context.routeType,
    renderSource: context.renderSource,
    revalidateReason: context.revalidateReason,
    error: { name, message, digest },
  }));
}
