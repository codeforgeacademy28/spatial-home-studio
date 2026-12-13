import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { validateHouse, type House } from "../src/model";
import { AGENT_GUIDE, runTool, TOOLS } from "./tools";

const HOUSE_FILE = resolve(process.cwd(), process.env.HOUSE_FILE ?? "public/house.json");

function readHouse(): House {
  return JSON.parse(readFileSync(HOUSE_FILE, "utf8")) as House;
}

function writeHouse(house: House): void {
  const issues = validateHouse(house);
  if (issues.length) throw new Error(`Refusing to save an invalid model: ${issues.join("; ")}`);
  writeFileSync(HOUSE_FILE, `${JSON.stringify(house, null, 2)}\n`, "utf8");
}

const server = new Server(
  { name: "spatial-home-studio", version: "0.2.0" },
  { capabilities: { tools: {}, resources: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const house = readHouse();
  const outcome = runTool(house, request.params.name, (request.params.arguments ?? {}) as Record<string, unknown>);
  if (outcome.model) writeHouse(outcome.model);
  return {
    content: [{ type: "text" as const, text: outcome.text }],
    isError: outcome.isError ?? false,
  };
});

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: "house://model",
      name: "House model",
      description: "The canonical house JSON (levels, walls, openings, rooms, furniture).",
      mimeType: "application/json",
    },
    {
      uri: "house://guide",
      name: "Agent guide",
      description: "How to edit the house safely.",
      mimeType: "text/markdown",
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;
  if (uri === "house://model") {
    return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(readHouse(), null, 2) }] };
  }
  if (uri === "house://guide") {
    return { contents: [{ uri, mimeType: "text/markdown", text: AGENT_GUIDE }] };
  }
  throw new Error(`Unknown resource: ${uri}`);
});

await server.connect(new StdioServerTransport());
console.error(`[spatial-home-studio] MCP server ready. Model file: ${HOUSE_FILE}`);
