import { RateLimiter } from "./rate-limiter.js";
import type {
  DiscordGuild,
  DiscordChannel,
  DiscordMessage,
  SearchResult,
  SearchParams,
} from "../types.js";

const DISCORD_API_BASE = "https://discord.com/api/v10";

export class DiscordClient {
  private token: string;
  private rateLimiter: RateLimiter;
  private channelCache: Map<string, DiscordChannel> = new Map();
  private guildCache: Map<string, DiscordGuild> = new Map();

  constructor(token: string) {
    this.token = token;
    this.rateLimiter = new RateLimiter();
  }

  getChannelFromCache(channelId: string): DiscordChannel | undefined {
    return this.channelCache.get(channelId);
  }

  getGuildFromCache(guildId: string): DiscordGuild | undefined {
    return this.guildCache.get(guildId);
  }

  private async request<T>(
    method: string,
    path: string,
    options?: { body?: unknown; retries?: number }
  ): Promise<T> {
    const route = `${method}:${path.split("?")[0]}`;
    const retries = options?.retries ?? 3;

    await this.rateLimiter.acquire(route);

    const response = await fetch(`${DISCORD_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: this.token,
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });

    this.rateLimiter.update(route, response.headers);

    if (response.status === 429) {
      if (retries > 0) {
        const waitTime = this.rateLimiter.handleRateLimitResponse(response.headers);
        await new Promise((resolve) => setTimeout(resolve, waitTime));
        return this.request(method, path, { ...options, retries: retries - 1 });
      }
      throw new Error("Rate limited: too many requests");
    }

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Discord API error (${response.status}): ${error}`);
    }

    return response.json() as Promise<T>;
  }

  async getGuilds(): Promise<DiscordGuild[]> {
    const guilds = await this.request<DiscordGuild[]>("GET", "/users/@me/guilds");
    for (const guild of guilds) {
      this.guildCache.set(guild.id, guild);
    }
    return guilds;
  }

  async getGuildChannels(guildId: string): Promise<DiscordChannel[]> {
    const channels = await this.request<DiscordChannel[]>("GET", `/guilds/${guildId}/channels`);
    for (const channel of channels) {
      this.channelCache.set(channel.id, channel);
    }
    return channels;
  }

  async ensureGuildChannelsCached(guildId: string): Promise<void> {
    const hasCachedChannels = Array.from(this.channelCache.values()).some(
      (ch) => ch.guild_id === guildId
    );
    if (!hasCachedChannels) {
      await this.getGuildChannels(guildId);
    }
  }

  async searchMessages(guildId: string, params: SearchParams): Promise<SearchResult> {
    const queryParams = new URLSearchParams();

    if (params.content) queryParams.set("content", params.content);
    if (params.author_id) queryParams.set("author_id", params.author_id);
    if (params.channel_id) queryParams.set("channel_id", params.channel_id);
    if (params.mentions) queryParams.set("mentions", params.mentions);
    if (params.has) queryParams.set("has", params.has);
    if (params.before) queryParams.set("max_id", params.before);
    if (params.after) queryParams.set("min_id", params.after);
    if (params.min_id) queryParams.set("min_id", params.min_id);
    if (params.max_id) queryParams.set("max_id", params.max_id);
    if (params.pinned !== undefined) queryParams.set("pinned", String(params.pinned));
    if (params.limit) queryParams.set("limit", String(params.limit));
    if (params.offset) queryParams.set("offset", String(params.offset));

    const query = queryParams.toString();
    const path = `/guilds/${guildId}/messages/search${query ? `?${query}` : ""}`;

    return this.request<SearchResult>("GET", path);
  }

  async getChannelMessages(
    channelId: string,
    options?: { before?: string; after?: string; around?: string; limit?: number }
  ): Promise<DiscordMessage[]> {
    const queryParams = new URLSearchParams();

    if (options?.before) queryParams.set("before", options.before);
    if (options?.after) queryParams.set("after", options.after);
    if (options?.around) queryParams.set("around", options.around);
    if (options?.limit) queryParams.set("limit", String(options.limit));

    const query = queryParams.toString();
    const path = `/channels/${channelId}/messages${query ? `?${query}` : ""}`;

    return this.request<DiscordMessage[]>("GET", path);
  }

  async getMessage(channelId: string, messageId: string): Promise<DiscordMessage> {
    return this.request<DiscordMessage>("GET", `/channels/${channelId}/messages/${messageId}`);
  }
}
