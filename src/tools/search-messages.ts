import { z } from "zod";
import type { DiscordClient } from "../discord/client.js";
import type { DiscordMessage } from "../types.js";
import { formatMessage, type FormattedMessage } from "../utils/format.js";

export const searchMessagesSchema = z.object({
  guild_id: z.string().describe("The ID of the guild/server to search in"),
  content: z.string().optional().describe("Text to search for in message content"),
  author_id: z.string().optional().describe("Filter by author user ID"),
  channel_id: z.string().optional().describe("Filter to a specific channel ID"),
  has: z
    .enum(["file", "link", "embed", "image", "video", "sound", "sticker"])
    .optional()
    .describe("Filter by attachment type"),
  before: z.string().optional().describe("Only messages before this date (ISO 8601 or message ID)"),
  after: z.string().optional().describe("Only messages after this date (ISO 8601 or message ID)"),
  limit: z.number().min(1).max(25).default(25).describe("Max results (1-25, default 25)"),
  offset: z.number().min(0).default(0).describe("Pagination offset"),
});

export type SearchMessagesInput = z.infer<typeof searchMessagesSchema>;

interface SearchResultMessage extends FormattedMessage {
  channel_name: string;
}

export async function searchMessages(client: DiscordClient, input: SearchMessagesInput) {
  // Ensure channels are cached for name lookup
  await client.ensureGuildChannelsCached(input.guild_id);

  const result = await client.searchMessages(input.guild_id, {
    content: input.content,
    author_id: input.author_id,
    channel_id: input.channel_id,
    has: input.has,
    before: input.before,
    after: input.after,
    limit: input.limit,
    offset: input.offset,
  });

  // Get guild name
  const guild = client.getGuildFromCache(input.guild_id);
  const guildName = guild?.name || "Unknown Server";

  // Discord returns messages in groups (for context), flatten and format
  const messages: SearchResultMessage[] = [];
  for (const group of result.messages) {
    // The first message in each group is the matched message
    if (group.length > 0) {
      const msg = group[0];
      const channel = client.getChannelFromCache(msg.channel_id);
      messages.push({
        ...formatMessage(msg),
        channel_name: channel?.name || "unknown",
      });
    }
  }

  return {
    guild_id: input.guild_id,
    guild_name: guildName,
    total_results: result.total_results,
    returned: messages.length,
    offset: input.offset,
    messages,
  };
}
