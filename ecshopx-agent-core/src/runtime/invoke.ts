import { getCatalogTool } from "../catalog/allCatalog.js";
import { EcshopxApiClient, stripMetaInputKeys, toolRequiresWriteGuard } from "../client/ecshopxClient.js";
import type { InvokeOptions, ToolInvokeResult } from "../types.js";
import { buildSessionCacheScopeKey, SessionCache } from "./sessionCache.js";

export async function invokeToolByKey(
  toolKey: string,
  input: Record<string, unknown>,
  options: InvokeOptions,
  client: EcshopxApiClient = new EcshopxApiClient()
): Promise<ToolInvokeResult> {
  const tool = getCatalogTool(toolKey);
  return client.invoke(tool, input, options);
}

/** Wraps the client with optional GET response caching for catalog tools. */
export async function invokeWithSessionCache(
  client: EcshopxApiClient,
  cache: SessionCache,
  toolKey: string,
  input: Record<string, unknown>,
  options: InvokeOptions
): Promise<ToolInvokeResult> {
  const tool = getCatalogTool(toolKey);
  const cleanedForKey = stripMetaInputKeys(input);
  const scopeKey = buildSessionCacheScopeKey(tool, options);
  const hasFields =
    Boolean(options.fields?.length) ||
    Boolean(input.fields ?? input._fields);
  const hasDryRun = Boolean(options.dryRun ?? input.dry_run ?? input._dry_run);

  /** Tools under write-guard (requiresConfirmation or ECX_GUARD_ALL_WRITES) may implicit dry-run; never use GET cache for them. */
  if (toolRequiresWriteGuard(tool)) {
    return client.invoke(tool, input, options);
  }

  if (!hasFields && !hasDryRun) {
    const hit = cache.get(tool, cleanedForKey, scopeKey);
    if (hit) {
      return {
        tool,
        request: {
          method: tool.endpoint.method,
          url: "(session-cache)",
          query: {},
          body: undefined
        },
        status: hit.status,
        data: hit.data,
        summary: hit.summary,
        fromCache: true
      };
    }
  }

  const result = await client.invoke(tool, input, options);
  if (
    !hasFields &&
    !hasDryRun &&
    result.status >= 200 &&
    result.status < 300 &&
    !result.refreshedToken
  ) {
    cache.set(tool, cleanedForKey, { status: result.status, data: result.data, summary: result.summary }, scopeKey);
  }
  return result;
}
