import { z } from "zod";
import type { DiscordClient } from "../discord/client.js";

export const listGuildsSchema = z.object({});

export type ListGuildsInput = z.infer<typeof listGuildsSchema>;

interface FormattedGuild {
  id: string;
  name: string;
  icon_url?: string;
}

export async function listGuilds(client: DiscordClient, _input: ListGuildsInput) {
  const guilds = await client.getGuilds();

  const formatted: FormattedGuild[] = guilds.map((guild) => ({
    id: guild.id,
    name: guild.name,
    icon_url: guild.icon
      ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png`
      : undefined,
  }));

  return {
    count: formatted.length,
    guilds: formatted,
  };
}
