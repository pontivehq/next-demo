import { mcpResource, resourceServer } from "@/lib/mcp";

/**
 * The protected resource metadata of `/mcp` (RFC 9728): the API identifier,
 * the instance that issues its tokens, and its scopes. The path is the
 * identifier's, `/.well-known/oauth-protected-resource` with `/mcp` after it,
 * and it is the URL the 401 on `/mcp` names.
 *
 * Read per request, because the identifier may come from the request's own
 * host (lib/mcp.ts).
 */
export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return resourceServer(mcpResource(request.headers)).metadataRoute.GET(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return resourceServer(mcpResource(request.headers)).metadataRoute.OPTIONS(request);
}
