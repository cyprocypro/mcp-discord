import { z } from "zod";
import type { DiscordClient } from "../discord/client.js";
import type { DiscordMessage } from "../types.js";
import { formatMessage, type FormattedMessage } from "../utils/format.js";

// Conservative rate limit settings to avoid Discord blocks
const DELAY_BETWEEN_REQUESTS_MS = 500; // 2 req/sec max (Discord allows ~5/sec but we're conservative)
const MAX_RESULTS_PER_REQUEST = 25; // Discord API limit
const ABSOLUTE_MAX_MESSAGES = 1000; // Hard cap to prevent excessive API usage

export const getDailySummarySchema = z.object({
  guild_id: z.string().describe("The ID of the guild/server to summarize"),
  channel_ids: z
    .array(z.string())
    .optional()
    .describe("Specific channel IDs to include (default: all text channels)"),
  hours: z
    .number()
    .min(1)
    .max(168) // Max 1 week
    .default(24)
    .describe("Hours to look back (1-168, default: 24)"),
  max_messages: z
    .number()
    .min(25)
    .max(ABSOLUTE_MAX_MESSAGES)
    .default(500)
    .describe(`Maximum messages to fetch (25-${ABSOLUTE_MAX_MESSAGES}, default: 500). Higher values = more API calls.`),
});

export type GetDailySummaryInput = z.infer<typeof getDailySummarySchema>;

interface ChannelSummary {
  channel_id: string;
  channel_name: string;
  message_count: number;
  messages: FormattedMessage[];
}

interface AuthorStats {
  author_id: string;
  author_name: string;
  message_count: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Discord epoch (Jan 1, 2015) in milliseconds
const DISCORD_EPOCH = 1420070400000n;

// Convert a Date to a Discord snowflake ID
// Snowflake = (timestamp_ms - discord_epoch) << 22
function dateToSnowflake(date: Date): string {
  const timestamp = BigInt(date.getTime());
  const snowflake = (timestamp - DISCORD_EPOCH) << 22n;
  return snowflake.toString();
}

export async function getDailySummary(client: DiscordClient, input: GetDailySummaryInput) {
  const { guild_id, channel_ids, hours, max_messages } = input;

  // Calculate the cutoff timestamp and convert to snowflake
  const cutoffDate = new Date(Date.now() - hours * 60 * 60 * 1000);
  const afterSnowflake = dateToSnowflake(cutoffDate);

  // Ensure guild channels are cached for name lookup
  await client.ensureGuildChannelsCached(guild_id);
  const guild = client.getGuildFromCache(guild_id);
  const guildName = guild?.name || "Unknown Server";

  // Collect all messages with pagination
  const allMessages: DiscordMessage[] = [];
  let offset = 0;
  let totalResults = 0;
  let apiCallCount = 0;
  let hasMore = true;

  // Calculate max API calls based on max_messages
  const maxApiCalls = Math.ceil(max_messages / MAX_RESULTS_PER_REQUEST);

  while (hasMore && allMessages.length < max_messages && apiCallCount < maxApiCalls) {
    // Rate limit safety: add delay between requests (except first)
    if (apiCallCount > 0) {
      await sleep(DELAY_BETWEEN_REQUESTS_MS);
    }

    const searchParams: {
      min_id: string;
      limit: number;
      offset: number;
      channel_id?: string;
    } = {
      min_id: afterSnowflake,
      limit: MAX_RESULTS_PER_REQUEST,
      offset,
    };

    // If specific channels requested, search each one
    // Otherwise search the whole guild
    if (channel_ids && channel_ids.length > 0) {
      // For multiple channels, we need to search each separately
      // This is more API calls but more accurate
      for (const channelId of channel_ids) {
        if (allMessages.length >= max_messages) break;
        if (apiCallCount > 0) {
          await sleep(DELAY_BETWEEN_REQUESTS_MS);
        }

        const result = await client.searchMessages(guild_id, {
          ...searchParams,
          channel_id: channelId,
          offset: 0, // Reset offset for each channel
        });
        apiCallCount++;

        if (result.messages.length === 0) continue;

        // Extract messages from search result groups
        for (const group of result.messages) {
          if (group.length > 0 && allMessages.length < max_messages) {
            allMessages.push(group[0]);
          }
        }
      }
      hasMore = false; // Single pass for channel-specific search
    } else {
      // Search entire guild
      const result = await client.searchMessages(guild_id, searchParams);
      apiCallCount++;

      if (apiCallCount === 1) {
        totalResults = result.total_results;
      }

      if (result.messages.length === 0) {
        hasMore = false;
      } else {
        // Extract messages from search result groups
        for (const group of result.messages) {
          if (group.length > 0 && allMessages.length < max_messages) {
            allMessages.push(group[0]);
          }
        }
        offset += MAX_RESULTS_PER_REQUEST;
        hasMore = result.messages.length === MAX_RESULTS_PER_REQUEST;
      }
    }
  }

  // Deduplicate messages by ID (search can return duplicates)
  const uniqueMessages = new Map<string, DiscordMessage>();
  for (const msg of allMessages) {
    if (!uniqueMessages.has(msg.id)) {
      uniqueMessages.set(msg.id, msg);
    }
  }

  // Group messages by channel
  const channelGroups = new Map<string, DiscordMessage[]>();
  for (const msg of uniqueMessages.values()) {
    const existing = channelGroups.get(msg.channel_id) || [];
    existing.push(msg);
    channelGroups.set(msg.channel_id, existing);
  }

  // Build channel summaries
  const channelSummaries: ChannelSummary[] = [];
  for (const [channelId, messages] of channelGroups) {
    const channel = client.getChannelFromCache(channelId);
    // Sort messages by timestamp (oldest first)
    messages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    channelSummaries.push({
      channel_id: channelId,
      channel_name: channel?.name || "unknown",
      message_count: messages.length,
      messages: messages.map(formatMessage),
    });
  }

  // Sort channels by message count (most active first)
  channelSummaries.sort((a, b) => b.message_count - a.message_count);

  // Calculate author statistics
  const authorCounts = new Map<string, { name: string; count: number }>();
  for (const msg of uniqueMessages.values()) {
    const authorId = msg.author.id;
    const authorName = msg.author.global_name || msg.author.username;
    const existing = authorCounts.get(authorId) || { name: authorName, count: 0 };
    existing.count++;
    authorCounts.set(authorId, existing);
  }

  const activeAuthors: AuthorStats[] = Array.from(authorCounts.entries())
    .map(([authorId, { name, count }]) => ({
      author_id: authorId,
      author_name: name,
      message_count: count,
    }))
    .sort((a, b) => b.message_count - a.message_count)
    .slice(0, 20); // Top 20 authors

  const wasTruncated = uniqueMessages.size >= max_messages || (totalResults > 0 && totalResults > uniqueMessages.size);

  return {
    guild_id,
    guild_name: guildName,
    period: {
      hours,
      from: cutoffDate.toISOString(),
      to: new Date().toISOString(),
    },
    stats: {
      total_messages: uniqueMessages.size,
      total_channels: channelSummaries.length,
      total_authors: authorCounts.size,
      api_calls_made: apiCallCount,
      was_truncated: wasTruncated,
      truncation_limit: wasTruncated ? max_messages : undefined,
    },
    active_authors: activeAuthors,
    channels: channelSummaries,
  };
}
