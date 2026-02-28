import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { registerCheckReversibility } from "../src/tools/check-reversibility.js";
import { registerLookupAction } from "../src/tools/lookup-action.js";
import { registerListPlatforms } from "../src/tools/list-platforms.js";
import { registerGetPlatform } from "../src/tools/get-platform.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function createMockResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

async function createTestClientServer() {
  const server = new McpServer({ name: "undo-mcp", version: "1.0.0" });
  registerCheckReversibility(server);
  registerLookupAction(server);
  registerListPlatforms(server);
  registerGetPlatform(server);

  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);
  await client.connect(clientTransport);

  return { server, client };
}

describe("Undo MCP Server", () => {
  let client: Client;
  let server: McpServer;

  beforeEach(async () => {
    mockFetch.mockReset();
    const result = await createTestClientServer();
    client = result.client;
    server = result.server;
  });

  afterEach(async () => {
    await client.close();
    await server.close();
  });

  describe("Tool listing", () => {
    it("lists all four tools", async () => {
      const result = await client.listTools();
      const names = result.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        "check_reversibility",
        "get_platform",
        "list_platforms",
        "lookup_action",
      ]);
    });

    it("check_reversibility has correct required fields", async () => {
      const result = await client.listTools();
      const tool = result.tools.find((t) => t.name === "check_reversibility");
      expect(tool).toBeDefined();
      expect(tool!.inputSchema.required).toEqual([
        "platform",
        "resource",
        "action",
      ]);
    });

    it("lookup_action has correct required fields", async () => {
      const result = await client.listTools();
      const tool = result.tools.find((t) => t.name === "lookup_action");
      expect(tool).toBeDefined();
      expect(tool!.inputSchema.required).toEqual([
        "platform",
        "resource",
        "action",
      ]);
    });

    it("get_platform requires platform_id", async () => {
      const result = await client.listTools();
      const tool = result.tools.find((t) => t.name === "get_platform");
      expect(tool).toBeDefined();
      expect(tool!.inputSchema.required).toEqual(["platform_id"]);
    });

    it("list_platforms has empty input schema", async () => {
      const result = await client.listTools();
      const tool = result.tools.find((t) => t.name === "list_platforms");
      expect(tool).toBeDefined();
      expect(tool!.inputSchema.required).toBeUndefined();
    });

    it("all tools have descriptions", async () => {
      const result = await client.listTools();
      for (const tool of result.tools) {
        expect(tool.description).toBeTruthy();
      }
    });
  });

  describe("check_reversibility tool", () => {
    it("sends correct POST request", async () => {
      const mockResponse = {
        data: {
          platform: "github",
          resource: "repository",
          action: "delete",
          reversibility_level: "irreversible",
          risk_score: 0.95,
          recovery_mechanism: "none",
          recovery_window: null,
          permanent_conditions: ["Repository and all data permanently removed"],
          safer_alternatives: [
            { action: "archive", description: "Archive instead of deleting" },
          ],
          batch_warning: null,
          summary: "Deleting a GitHub repository is irreversible",
        },
      };
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResponse));

      const result = await client.callTool({
        name: "check_reversibility",
        arguments: {
          platform: "github",
          resource: "repository",
          action: "delete",
        },
      });

      expect(mockFetch).toHaveBeenCalledOnce();
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain("/v1/check");
      expect(options.method).toBe("POST");
      const body = JSON.parse(options.body);
      expect(body.platform).toBe("github");
      expect(body.resource).toBe("repository");
      expect(body.action).toBe("delete");

      expect(result.isError).toBeFalsy();
      const content = result.content as Array<{ type: string; text: string }>;
      const parsed = JSON.parse(content[0].text);
      expect(parsed.data.reversibility_level).toBe("irreversible");
    });

    it("includes optional scope and count", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ data: { reversibility_level: "irreversible" } })
      );

      await client.callTool({
        name: "check_reversibility",
        arguments: {
          platform: "slack",
          resource: "message",
          action: "delete",
          scope: "batch",
          count: 50,
        },
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.scope).toBe("batch");
      expect(body.count).toBe(50);
    });

    it("returns isError on 429 rate limit", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse(
          { error: "rate_limited", message: "Free tier limit exceeded" },
          429
        )
      );

      const result = await client.callTool({
        name: "check_reversibility",
        arguments: {
          platform: "github",
          resource: "repository",
          action: "delete",
        },
      });

      expect(result.isError).toBe(true);
    });

    it("handles network failure gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await client.callTool({
        name: "check_reversibility",
        arguments: {
          platform: "github",
          resource: "repository",
          action: "delete",
        },
      });

      expect(result.isError).toBe(true);
      const content = result.content as Array<{ type: string; text: string }>;
      const parsed = JSON.parse(content[0].text);
      expect(parsed.error).toBe("request_failed");
      expect(parsed.message).toBe("Network error");
    });
  });

  describe("lookup_action tool", () => {
    it("sends correct POST request", async () => {
      const mockResponse = {
        data: {
          platform: "github",
          resource: "branch",
          action: "delete",
          reversibility_level: "reversible",
          recovery_mechanism: "git reflog",
          recovery_window: "30 days",
          safer_alternative: null,
        },
      };
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResponse));

      const result = await client.callTool({
        name: "lookup_action",
        arguments: {
          platform: "github",
          resource: "branch",
          action: "delete",
        },
      });

      expect(mockFetch).toHaveBeenCalledOnce();
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain("/v1/lookup");
      expect(options.method).toBe("POST");

      expect(result.isError).toBeFalsy();
    });

    it("handles server error", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ error: "internal_error" }, 500)
      );

      const result = await client.callTool({
        name: "lookup_action",
        arguments: {
          platform: "github",
          resource: "repo",
          action: "delete",
        },
      });

      expect(result.isError).toBe(true);
    });
  });

  describe("list_platforms tool", () => {
    it("sends correct GET request", async () => {
      const mockResponse = {
        data: {
          platforms: [
            { id: "github", action_count: 15 },
            { id: "slack", action_count: 12 },
          ],
          total: 2,
        },
      };
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResponse));

      const result = await client.callTool({
        name: "list_platforms",
        arguments: {},
      });

      expect(mockFetch).toHaveBeenCalledOnce();
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain("/v1/platforms");
      expect(options.method).toBeUndefined();

      expect(result.isError).toBeFalsy();
      const content = result.content as Array<{ type: string; text: string }>;
      const parsed = JSON.parse(content[0].text);
      expect(parsed.data.platforms).toHaveLength(2);
    });

    it("handles network failure gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Connection refused"));

      const result = await client.callTool({
        name: "list_platforms",
        arguments: {},
      });

      expect(result.isError).toBe(true);
      const content = result.content as Array<{ type: string; text: string }>;
      const parsed = JSON.parse(content[0].text);
      expect(parsed.error).toBe("request_failed");
    });
  });

  describe("get_platform tool", () => {
    it("sends correct GET request with URL-encoded platform_id", async () => {
      const mockResponse = {
        data: {
          platform: "github",
          actions: [
            {
              resource: "repository",
              action: "delete",
              reversibility_level: "irreversible",
            },
          ],
          total: 1,
        },
      };
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResponse));

      const result = await client.callTool({
        name: "get_platform",
        arguments: { platform_id: "github" },
      });

      expect(mockFetch).toHaveBeenCalledOnce();
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain("/v1/platforms/github");
      expect(options.method).toBeUndefined();

      expect(result.isError).toBeFalsy();
    });

    it("URL-encodes special characters in platform_id", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ data: { platform: "my platform", actions: [] } })
      );

      await client.callTool({
        name: "get_platform",
        arguments: { platform_id: "my platform" },
      });

      const url = mockFetch.mock.calls[0][0] as string;
      expect(url).toContain("/v1/platforms/my%20platform");
    });

    it("returns isError on 404", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse(
          { error: "not_found", message: "Platform not found" },
          404
        )
      );

      const result = await client.callTool({
        name: "get_platform",
        arguments: { platform_id: "nonexistent" },
      });

      expect(result.isError).toBe(true);
    });
  });

  describe("Configuration", () => {
    it("uses default API URL", async () => {
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ data: { reversibility_level: "reversible" } })
      );

      await client.callTool({
        name: "check_reversibility",
        arguments: {
          platform: "github",
          resource: "repo",
          action: "delete",
        },
      });

      const url = mockFetch.mock.calls[0][0] as string;
      expect(url).toBe("https://undo.agentutil.net/v1/check");
    });
  });
});

describe("Configuration module", () => {
  it("exports default API URL", async () => {
    const config = await import("../src/config.js");
    expect(config.API_URL).toBe("https://undo.agentutil.net");
    expect(config.REQUEST_TIMEOUT_MS).toBe(10_000);
  });
});
