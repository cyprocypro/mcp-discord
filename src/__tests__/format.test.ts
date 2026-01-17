import { describe, it, expect } from "vitest";
import { formatMessage, formatZodError } from "../utils/format.js";
import type { DiscordMessage } from "../types.js";

describe("formatMessage", () => {
  const createMessage = (overrides: Partial<DiscordMessage> = {}): DiscordMessage => ({
    id: "123456789",
    channel_id: "987654321",
    author: {
      id: "111222333",
      username: "testuser",
      discriminator: "0",
      global_name: "Test User",
    },
    content: "Hello, world!",
    timestamp: "2024-01-15T10:30:00.000Z",
    attachments: [],
    embeds: [],
    mentions: [],
    ...overrides,
  });

  it("should extract correct fields from Discord message", () => {
    const message = createMessage();
    const formatted = formatMessage(message);

    expect(formatted.id).toBe("123456789");
    expect(formatted.channel_id).toBe("987654321");
    expect(formatted.author_id).toBe("111222333");
    expect(formatted.content).toBe("Hello, world!");
    expect(formatted.timestamp).toBe("2024-01-15T10:30:00.000Z");
  });

  it("should use global_name when available", () => {
    const message = createMessage({
      author: {
        id: "111222333",
        username: "testuser",
        discriminator: "0",
        global_name: "Display Name",
      },
    });

    const formatted = formatMessage(message);

    expect(formatted.author).toBe("Display Name");
  });

  it("should fallback to username when global_name is missing", () => {
    const message = createMessage({
      author: {
        id: "111222333",
        username: "testuser",
        discriminator: "0",
        global_name: undefined,
      },
    });

    const formatted = formatMessage(message);

    expect(formatted.author).toBe("testuser");
  });

  it("should map attachment URLs", () => {
    const message = createMessage({
      attachments: [
        { id: "1", filename: "image.png", url: "https://cdn.discord.com/1.png", size: 1024 },
        { id: "2", filename: "doc.pdf", url: "https://cdn.discord.com/2.pdf", size: 2048 },
      ],
    });

    const formatted = formatMessage(message);

    expect(formatted.attachments).toEqual([
      "https://cdn.discord.com/1.png",
      "https://cdn.discord.com/2.pdf",
    ]);
  });

  it("should return empty array for no attachments", () => {
    const message = createMessage({ attachments: [] });
    const formatted = formatMessage(message);

    expect(formatted.attachments).toEqual([]);
  });

  it("should detect embeds presence", () => {
    const messageWithEmbeds = createMessage({
      embeds: [{ title: "Embed Title" }],
    });
    const messageWithoutEmbeds = createMessage({ embeds: [] });

    expect(formatMessage(messageWithEmbeds).has_embeds).toBe(true);
    expect(formatMessage(messageWithoutEmbeds).has_embeds).toBe(false);
  });

  it("should include reply_to when message is a reply", () => {
    const referencedMessage = createMessage({ id: "original_msg_id" });
    const replyMessage = createMessage({
      referenced_message: referencedMessage,
    });

    const formatted = formatMessage(replyMessage);

    expect(formatted.reply_to).toBe("original_msg_id");
  });

  it("should have undefined reply_to when not a reply", () => {
    const message = createMessage();
    const formatted = formatMessage(message);

    expect(formatted.reply_to).toBeUndefined();
  });
});

describe("formatZodError", () => {
  it("should format Zod errors with path info", () => {
    const zodError = new Error("Validation failed") as Error & {
      errors: Array<{ path: (string | number)[]; message: string }>;
    };
    zodError.name = "ZodError";
    zodError.errors = [
      { path: ["guild_id"], message: "Required" },
      { path: ["limit"], message: "Number must be less than or equal to 25" },
    ];

    const result = formatZodError(zodError);

    expect(result).toContain("Invalid input:");
    expect(result).toContain("guild_id: Required");
    expect(result).toContain("limit: Number must be less than or equal to 25");
  });

  it("should handle empty path in Zod errors", () => {
    const zodError = new Error("Validation failed") as Error & {
      errors: Array<{ path: (string | number)[]; message: string }>;
    };
    zodError.name = "ZodError";
    zodError.errors = [{ path: [], message: "Invalid input type" }];

    const result = formatZodError(zodError);

    expect(result).toContain("input: Invalid input type");
  });

  it("should handle regular Error objects", () => {
    const error = new Error("Something went wrong");
    const result = formatZodError(error);

    expect(result).toBe("Something went wrong");
  });

  it("should handle string errors", () => {
    const result = formatZodError("String error message");

    expect(result).toBe("String error message");
  });

  it("should handle non-error objects", () => {
    const result = formatZodError({ some: "object" });

    expect(result).toBe("[object Object]");
  });
});
