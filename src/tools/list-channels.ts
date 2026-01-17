import { z } from "zod";
import type { DiscordClient } from "../discord/client.js";
import { ChannelType } from "../types.js";

export const listChannelsSchema = z.object({
  guild_id: z.string().describe("The ID of the guild/server to list channels for"),
  type: z
    .enum(["text", "voice", "category", "thread", "forum", "all"])
    .default("text")
    .describe("Filter by channel type (default: text)"),
});

export type ListChannelsInput = z.infer<typeof listChannelsSchema>;

interface FormattedChannel {
  id: string;
  name: string;
  type: string;
  topic?: string;
  parent_id?: string;
}

function getChannelTypeName(type: number): string {
  switch (type) {
    case ChannelType.GUILD_TEXT:
      return "text";
    case ChannelType.GUILD_VOICE:
      return "voice";
    case ChannelType.GUILD_CATEGORY:
      return "category";
    case ChannelType.GUILD_ANNOUNCEMENT:
      return "announcement";
    case ChannelType.PUBLIC_THREAD:
    case ChannelType.PRIVATE_THREAD:
    case ChannelType.ANNOUNCEMENT_THREAD:
      return "thread";
    case ChannelType.GUILD_FORUM:
      return "forum";
    case ChannelType.GUILD_STAGE_VOICE:
      return "stage";
    default:
      return "unknown";
  }
}

function matchesTypeFilter(channelType: number, filter: string): boolean {
  if (filter === "all") return true;

  const typeName = getChannelTypeName(channelType);
  return typeName === filter;
}

export async function listChannels(client: DiscordClient, input: ListChannelsInput) {
  const channels = await client.getGuildChannels(input.guild_id);

  const filtered = channels.filter((ch) => matchesTypeFilter(ch.type, input.type));

  const formatted: FormattedChannel[] = filtered.map((channel) => ({
    id: channel.id,
    name: channel.name || "unnamed",
    type: getChannelTypeName(channel.type),
    topic: channel.topic || undefined,
    parent_id: channel.parent_id || undefined,
  }));

  // Sort by name
  formatted.sort((a, b) => a.name.localeCompare(b.name));

  return {
    count: formatted.length,
    channels: formatted,
  };
}
