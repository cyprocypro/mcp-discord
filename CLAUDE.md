# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build Commands

```bash
npm run build       # Compile TypeScript to dist/
npm run dev         # Watch mode for development
npm start           # Run the MCP server
npm run setup       # Interactive token configuration
npm test            # Run tests
npm run test:watch  # Run tests in watch mode
npm run release     # Create a new release (bumps version, tags, pushes, creates GitHub release)
```

## Architecture

This is an MCP (Model Context Protocol) server that wraps Discord's native search API for use with Claude Code.

### Key Components

- **src/index.ts** - MCP server entry point. Registers tools and handles requests via stdio transport.
- **src/setup.ts** - Interactive CLI for token configuration.
- **src/config.ts** - Config file management. Token stored in `~/.config/mcp-discord/config.json`.
- **src/discord/client.ts** - Discord API client with rate limiting and caching. All API calls go through here.
- **src/discord/rate-limiter.ts** - Token bucket rate limiter that respects Discord's per-route limits.
- **src/tools/** - Individual MCP tool implementations (search_messages, list_guilds, list_channels, get_message_context).
- **src/utils/format.ts** - Shared message formatting and error handling utilities.

### Data Flow

1. Claude Code sends tool requests via stdio
2. `index.ts` routes to appropriate tool handler
3. Tool validates input with Zod schema
4. `DiscordClient` makes API call with rate limiting
5. Response is formatted and returned as JSON

### Caching

`DiscordClient` caches guild and channel metadata to reduce API calls and provide channel names in search results. Cache is populated when `getGuilds()` or `getGuildChannels()` are called.

## Discord API Notes

- Uses user token authentication (not bot token) for native search access
- Search endpoint: `GET /guilds/{id}/messages/search`
- Rate limits: ~50 req/sec with per-route buckets
- Search results limited to 25 per request by Discord

## Git Conventions

- Follow [Conventional Commits](https://www.conventionalcommits.org/) format (commitlint)
- Do not add Co-Authored-By or similar trailers to commit messages
- Keep commit messages concise and descriptive
