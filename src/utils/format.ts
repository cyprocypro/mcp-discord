import type { DiscordMessage } from "../types.js";

export interface FormattedMessage {
  id: string;
  channel_id: string;
  author: string;
  author_id: string;
  content: string;
  timestamp: string;
  attachments: string[];
  has_embeds: boolean;
  reply_to?: string;
}

export function formatMessage(msg: DiscordMessage): FormattedMessage {
  return {
    id: msg.id,
    channel_id: msg.channel_id,
    author: msg.author.global_name || msg.author.username,
    author_id: msg.author.id,
    content: msg.content,
    timestamp: msg.timestamp,
    attachments: msg.attachments.map((a) => a.url),
    has_embeds: msg.embeds.length > 0,
    reply_to: msg.referenced_message?.id,
  };
}

export function formatZodError(error: unknown): string {
  if (error instanceof Error && error.name === "ZodError") {
    const zodError = error as unknown as { errors: Array<{ path: (string | number)[]; message: string }> };
    const issues = zodError.errors
      .map((e) => `  - ${e.path.join(".") || "input"}: ${e.message}`)
      .join("\n");
    return `Invalid input:\n${issues}`;
  }
  return error instanceof Error ? error.message : String(error);
}
