#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { DiscordClient } from "./discord/client.js";
import { searchMessages, searchMessagesSchema } from "./tools/search-messages.js";
import { listGuilds, listGuildsSchema } from "./tools/list-guilds.js";
import { listChannels, listChannelsSchema } from "./tools/list-channels.js";
import { getMessageContext, getMessageContextSchema } from "./tools/get-message-context.js";
import { getDailySummary, getDailySummarySchema } from "./tools/get-daily-summary.js";
import { formatZodError } from "./utils/format.js";
import { getToken, getConfigPath } from "./config.js";

const token = getToken();

if (!token) {
  console.error("Error: Discord token not configured.");
  console.error("");
  console.error("To configure, run:");
  console.error("  npx mcp-discord-setup");
  console.error("");
  console.error("Or set DISCORD_USER_TOKEN environment variable.");
  console.error(`Config file location: ${getConfigPath()}`);
  process.exit(1);
}

const discordClient = new DiscordClient(token);

const server = new Server(
  {
    name: "discord-search",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "search_messages",
        description:
          "Search Discord messages in a guild/server using Discord's native search. " +
          "Supports filtering by content, author, channel, date range, and attachment type.",
        inputSchema: {
          type: "object",
          properties: {
            guild_id: {
              type: "string",
              description: "The ID of the guild/server to search in",
            },
            content: {
              type: "string",
              description: "Text to search for in message content",
            },
            author_id: {
              type: "string",
              description: "Filter by author user ID",
            },
            channel_id: {
              type: "string",
              description: "Filter to a specific channel ID",
            },
            has: {
              type: "string",
              enum: ["file", "link", "embed", "image", "video", "sound", "sticker"],
              description: "Filter by attachment type",
            },
            before: {
              type: "string",
              description: "Only messages before this date (ISO 8601) or message ID",
            },
            after: {
              type: "string",
              description: "Only messages after this date (ISO 8601) or message ID",
            },
            limit: {
              type: "number",
              description: "Max results (1-25, default 25)",
              default: 25,
            },
            offset: {
              type: "number",
              description: "Pagination offset",
              default: 0,
            },
          },
          required: ["guild_id"],
        },
      },
      {
        name: "list_guilds",
        description: "List all Discord servers/guilds you have access to",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_channels",
        description: "List channels in a Discord server/guild",
        inputSchema: {
          type: "object",
          properties: {
            guild_id: {
              type: "string",
              description: "The ID of the guild/server to list channels for",
            },
            type: {
              type: "string",
              enum: ["text", "voice", "category", "thread", "forum", "all"],
              description: "Filter by channel type (default: text)",
              default: "text",
            },
          },
          required: ["guild_id"],
        },
      },
      {
        name: "get_message_context",
        description:
          "Get a message and its surrounding context (messages before and after)",
        inputSchema: {
          type: "object",
          properties: {
            guild_id: {
              type: "string",
              description: "The ID of the guild/server containing the message",
            },
            channel_id: {
              type: "string",
              description: "The ID of the channel containing the message",
            },
            message_id: {
              type: "string",
              description: "The ID of the target message",
            },
            content: {
              type: "string",
              description: "Text from the target message to help find it (recommended for reliable results)",
            },
            before_count: {
              type: "number",
              description: "Number of messages before (0-25, default 5)",
              default: 5,
            },
            after_count: {
              type: "number",
              description: "Number of messages after (0-25, default 5)",
              default: 5,
            },
          },
          required: ["guild_id", "channel_id", "message_id"],
        },
      },
      {
        name: "get_daily_summary",
        description:
          "Get a summary of all messages from a Discord server over a time period. " +
          "Useful for daily digests. Uses conservative rate limiting (500ms between requests) " +
          "to avoid Discord API blocks. Returns messages grouped by channel with author statistics.",
        inputSchema: {
          type: "object",
          properties: {
            guild_id: {
              type: "string",
              description: "The ID of the guild/server to summarize",
            },
            channel_ids: {
              type: "array",
              items: { type: "string" },
              description: "Specific channel IDs to include (default: all channels)",
            },
            hours: {
              type: "number",
              description: "Hours to look back (1-168, default: 24)",
              default: 24,
            },
            max_messages: {
              type: "number",
              description: "Maximum messages to fetch (25-1000, default: 500). Higher = more API calls.",
              default: 500,
            },
          },
          required: ["guild_id"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "search_messages": {
        const input = searchMessagesSchema.parse(args);
        const result = await searchMessages(discordClient, input);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      case "list_guilds": {
        const input = listGuildsSchema.parse(args);
        const result = await listGuilds(discordClient, input);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      case "list_channels": {
        const input = listChannelsSchema.parse(args);
        const result = await listChannels(discordClient, input);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      case "get_message_context": {
        const input = getMessageContextSchema.parse(args);
        const result = await getMessageContext(discordClient, input);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      case "get_daily_summary": {
        const input = getDailySummarySchema.parse(args);
        const result = await getDailySummary(discordClient, input);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const message = formatZodError(error);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Discord Search MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
