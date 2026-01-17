import { z } from "zod";
import type { DiscordClient } from "../discord/client.js";
import { formatMessage } from "../utils/format.js";
import type { DiscordMessage } from "../types.js";

export const getMessageContextSchema = z.object({
  guild_id: z.string().describe("The ID of the guild/server containing the message"),
  channel_id: z.string().describe("The ID of the channel containing the message"),
  message_id: z.string().describe("The ID of the target message"),
  content: z.string().optional().describe("Text from the target message to help find it (recommended for reliable results)"),
  before_count: z.number().min(0).max(25).default(5).describe("Number of messages before (0-25, default 5)"),
  after_count: z.number().min(0).max(25).default(5).describe("Number of messages after (0-25, default 5)"),
});

export type GetMessageContextInput = z.infer<typeof getMessageContextSchema>;

export async function getMessageContext(client: DiscordClient, input: GetMessageContextInput) {
  const { guild_id, channel_id, message_id, content, before_count, after_count } = input;

  // Discord search API returns each result with surrounding context messages.
  // When content is provided, we search for it to reliably find the target message.
  // Without content, results are based on activity/relevance and may miss the target.

  // If content provided, search for it first to find target and its natural context
  let contentSearchResult: { total_results: number; messages: DiscordMessage[][] } | null = null;
  if (content) {
    contentSearchResult = await client.searchMessages(guild_id, {
      channel_id,
      content,
      limit: 25,
    });
  }

  // Also do ID-range searches for additional context
  const inclusiveMaxId = (BigInt(message_id) + 1n).toString();
  const [beforeResult, afterResult] = await Promise.all([
    client.searchMessages(guild_id, {
      channel_id,
      max_id: inclusiveMaxId,
      limit: 25,
    }),
    after_count > 0
      ? client.searchMessages(guild_id, {
          channel_id,
          min_id: message_id,
          limit: 25,
        })
      : Promise.resolve({ total_results: 0, messages: [] as DiscordMessage[][] }),
  ]);

  // Flatten all messages from search results (each group has matched msg + context)
  const allMessages = new Map<string, DiscordMessage>();
  const allGroups = [
    ...(contentSearchResult?.messages ?? []),
    ...beforeResult.messages,
    ...afterResult.messages,
  ];
  for (const group of allGroups) {
    for (const msg of group) {
      if (msg && !allMessages.has(msg.id)) {
        allMessages.set(msg.id, msg);
      }
    }
  }

  // Find target message
  const targetMessage = allMessages.get(message_id) ?? null;

  // If target not found in search results, it may have been deleted or
  // not indexed. We still return available context around that ID.

  // Split into before/after based on message ID comparison
  const beforeMessages: DiscordMessage[] = [];
  const afterMessages: DiscordMessage[] = [];
  const targetId = BigInt(message_id);

  for (const msg of allMessages.values()) {
    const msgId = BigInt(msg.id);
    if (msgId < targetId) {
      beforeMessages.push(msg);
    } else if (msgId > targetId) {
      afterMessages.push(msg);
    }
  }

  // Sort and limit
  beforeMessages.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  afterMessages.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));

  const before = beforeMessages.slice(-before_count).map(formatMessage);
  const after = afterMessages.slice(0, after_count).map(formatMessage);

  return {
    guild_id,
    channel_id,
    before,
    target: targetMessage ? formatMessage(targetMessage) : null,
    after,
  };
}
