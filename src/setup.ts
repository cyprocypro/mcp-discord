#!/usr/bin/env node

import * as readline from "node:readline";
import { saveConfig, loadConfig, getConfigPath } from "./config.js";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log("\n🔧 Discord MCP Server Setup\n");
  console.log(`Config location: ${getConfigPath()}\n`);

  const existingConfig = loadConfig();
  if (existingConfig) {
    const masked = existingConfig.token.slice(0, 10) + "..." + existingConfig.token.slice(-4);
    console.log(`Existing token found: ${masked}\n`);

    const overwrite = await prompt("Overwrite existing token? (y/N): ");
    if (overwrite.toLowerCase() !== "y") {
      console.log("\nSetup cancelled. Existing config preserved.");
      rl.close();
      return;
    }
  }

  console.log("To get your Discord token:");
  console.log("  1. Open Discord in browser (discord.com/app)");
  console.log("  2. Open DevTools (F12) → Network tab");
  console.log("  3. Do any action, click a request to discord.com/api");
  console.log("  4. Copy the Authorization header value\n");

  const token = await prompt("Enter your Discord token: ");

  if (!token) {
    console.log("\nNo token provided. Setup cancelled.");
    rl.close();
    return;
  }

  // Basic validation
  if (token.length < 50) {
    console.log("\n⚠️  Warning: Token seems too short. Discord tokens are typically 70+ characters.");
    const proceed = await prompt("Save anyway? (y/N): ");
    if (proceed.toLowerCase() !== "y") {
      console.log("\nSetup cancelled.");
      rl.close();
      return;
    }
  }

  try {
    saveConfig({ token });
    console.log(`\n✅ Token saved to ${getConfigPath()}`);
    console.log("   File permissions set to 600 (owner read/write only)");
    console.log("\nYou can now use the Discord MCP server with Claude Code.");
    console.log("Restart Claude Code to pick up the new configuration.");
  } catch (error) {
    console.error("\n❌ Failed to save config:", error);
    process.exit(1);
  }

  rl.close();
}

main().catch((error) => {
  console.error("Setup failed:", error);
  process.exit(1);
});
