import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CONFIG_DIR = join(homedir(), ".config", "mcp-discord");
const CONFIG_FILE = join(CONFIG_DIR, "config.json");

interface Config {
  token: string;
}

function ensureConfigDir(): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

export function getConfigPath(): string {
  return CONFIG_FILE;
}

export function loadConfig(): Config | null {
  if (!existsSync(CONFIG_FILE)) {
    return null;
  }

  try {
    const content = readFileSync(CONFIG_FILE, "utf-8");
    const config = JSON.parse(content) as Config;
    return config.token ? config : null;
  } catch {
    return null;
  }
}

export function saveConfig(config: Config): void {
  ensureConfigDir();
  writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
  // Ensure permissions are correct even if file existed
  chmodSync(CONFIG_FILE, 0o600);
}

export function getToken(): string | null {
  // Priority: config file > environment variable
  const config = loadConfig();
  if (config?.token) {
    return config.token;
  }

  return process.env.DISCORD_USER_TOKEN || null;
}

export function configExists(): boolean {
  return existsSync(CONFIG_FILE) && loadConfig() !== null;
}
