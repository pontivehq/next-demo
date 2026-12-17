import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { BearerError } from "@pontive/server/resource-server";
import { authInfo } from "@pontive/server/resource-server/mcp";

import { mcpResource, ordersMcpServer, resourceServer } from "@/lib/mcp";

/**
 * The MCP endpoint, Streamable HTTP and stateless: every POST gets its own
 * server and transport, so any pod can answer any call and nothing outlives
 * the request.
 *
 * A call without a valid token for this API gets a 401 whose
 * `WWW-Authenticate` names the protected resource metadata
 * (`/.well-known/oauth-protected-resource/mcp`), which is how an MCP client
 * finds the instance to sign the user in at.
 *
 * proxy.ts leaves this path alone: a bearer call must never be sent through
 * the session handshake meant for pages.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const rs = resourceServer(mcpResource(request.headers));
  const principal = await rs.requireBearer()(request);
  if (principal instanceof Response) return principal;

  // A tools/call whose token holds none of the tool's scopes is refused here,
  // as a 403 naming the scope, which a client can step up from; inside the
  // server it could only be a tool error. The approval gate is left to
  // withToolScopes ("handler"), where the call's arguments are.
  const message: unknown = await request
    .clone()
    .json()
    .catch(() => undefined);
  if (message !== undefined) {
    try {
      await rs.authorizeToolCalls(principal, message, { approvals: "handler" });
    } catch (err) {
      if (err instanceof BearerError) return err.toResponse();
      throw err;
    }
  }

  const server = ordersMcpServer(rs);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    // One JSON answer per POST rather than an event stream: nothing here
    // streams, and a stateless server has nothing to send later.
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request, { authInfo: authInfo(rs, principal) });
  } finally {
    await server.close();
  }
}

/**
 * GET would open an event stream for messages the server sends on its own,
 * and DELETE would end a session; a stateless server has neither, so both are
 * answered 405, as the Streamable HTTP transport allows. The token is still
 * checked first, so an unauthenticated client gets the same 401 as on POST.
 */
async function notAllowed(request: Request): Promise<Response> {
  const principal = await resourceServer(mcpResource(request.headers)).requireBearer()(request);
  if (principal instanceof Response) return principal;

  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null },
    { status: 405, headers: { allow: "POST" } },
  );
}

export function GET(request: Request): Promise<Response> {
  return notAllowed(request);
}

export function DELETE(request: Request): Promise<Response> {
  return notAllowed(request);
}
