import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { API_URL, REQUEST_TIMEOUT_MS } from "../config.js";

export function registerGetPlatform(server: McpServer): void {
  server.tool(
    "get_platform",
    "Get all reversibility actions for a specific platform. Free endpoint — no payment required.",
    {
      platform_id: z.string().describe("Platform identifier (e.g. github, slack, aws)"),
    },
    async ({ platform_id }) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(
          () => controller.abort(),
          REQUEST_TIMEOUT_MS
        );

        const encodedId = encodeURIComponent(platform_id);
        const response = await fetch(
          `${API_URL}/v1/platforms/${encodedId}`,
          {
            headers: {
              Accept: "application/json",
            },
            signal: controller.signal,
          }
        );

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
