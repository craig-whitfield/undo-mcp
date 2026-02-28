import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { API_URL, REQUEST_TIMEOUT_MS } from "../config.js";

export function registerCheckReversibility(server: McpServer): void {
  server.tool(
    "check_reversibility",
    "Check if an action on a platform can be reversed. Returns reversibility level, risk score, recovery mechanism, and safer alternatives.",
    {
      platform: z.string().describe("Platform name (e.g. github, slack, aws)"),
      resource: z.string().describe("Resource type (e.g. repository, message, instance)"),
      action: z.string().describe("Action to check (e.g. delete, archive, merge)"),
      scope: z
        .enum(["single", "batch"])
        .optional()
        .describe("Whether this is a single item or batch operation"),
      count: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Number of items affected (for batch operations)"),
    },
    async ({ platform, resource, action, scope, count }) => {
      const body: Record<string, unknown> = { platform, resource, action };
      if (scope) body.scope = scope;
      if (count !== undefined) body.count = count;

      try {
        const controller = new AbortController();
        const timeout = setTimeout(
          () => controller.abort(),
          REQUEST_TIMEOUT_MS
        );

        const response = await fetch(`${API_URL}/v1/check`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        const data = await response.json();

        if (!response.ok) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(data, null, 2),
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(data, null, 2),
            },
          ],
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ error: "request_failed", message }),
            },
          ],
          isError: true,
        };
      }
    }
  );
}
