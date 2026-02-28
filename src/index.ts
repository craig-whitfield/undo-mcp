#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerCheckReversibility } from "./tools/check-reversibility.js";
import { registerLookupAction } from "./tools/lookup-action.js";
import { registerListPlatforms } from "./tools/list-platforms.js";
import { registerGetPlatform } from "./tools/get-platform.js";

const server = new McpServer({
  name: "undo-mcp",
  version: "1.0.0",
});

registerCheckReversibility(server);
registerLookupAction(server);
registerListPlatforms(server);
registerGetPlatform(server);

const transport = new StdioServerTransport();
await server.connect(transport);
