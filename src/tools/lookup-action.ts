import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { API_URL, REQUEST_TIMEOUT_MS } from "../config.js";

export function registerLookupAction(server: McpServer): void {
  server.tool(
    "lookup_action",
    "Look up detailed reversibility information for a specific platform action. Returns recovery mechanism, time window, and safer alternatives.",
    {
      platform: z.string().describe("Platform name (e.g. github, slack, aws)"),
      resource: z.string().describe("Resource type (e.g. repository, message, instance)"),
      action: z.string().describe("Action to look up (e.g. delete, archive, merge)"),
    },
    async ({ platform, resource, action }) => {
      const body = { platform, resource, action };

      try {
        const controller = new AbortController();
        const timeout = setTimeout(
          () => controller.abort(),
          REQUEST_TIMEOUT_MS
        );

        const response = await fetch(`${API_URL}/v1/lookup`, {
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
