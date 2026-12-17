import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { getStorageAdapter } from "@/lib/storage";
import type { RoutingMode } from "@/types/router";
import { loadEnvFiles } from "./env";
import {
  formatHelp,
  parseCliArgs,
  runAskCommand,
  runPolicyCommand,
  runResetCommand,
  runStatusCommand,
} from "./commands";

async function runInteractiveRepl(options: {
  mode?: RoutingMode;
  mock: boolean;
  noColor: boolean;
}): Promise<void> {
  const storage = getStorageAdapter();
  let activeMode = options.mode;
  let mockMode = options.mock;

  console.log("LLM Cost Autopilot Terminal REPL");
  console.log(
    `Storage: ${storage.mode} | Type a prompt, or /help, /status, /policy, /exit\n`
  );

  const rl = readline.createInterface({ input, output });

  try {
    while (true) {
      let line: string;
      try {
        line = await rl.question("autopilot> ");
      } catch {
        break;
      }

      const trimmed = line.trim();
      if (!trimmed) continue;

      if (trimmed === "/exit" || trimmed === "exit" || trimmed === "quit") {
        break;
      }
      if (trimmed === "/help") {
        console.log(`\n${formatHelp(options.noColor)}\n`);
        continue;
      }
      if (trimmed === "/status") {
        const res = await runStatusCommand(storage, { noColor: options.noColor });
        console.log(`\n${res.output}\n`);
        continue;
      }
      if (trimmed === "/policy") {
        const res = await runPolicyCommand(storage, { noColor: options.noColor });
        console.log(`\n${res.output}\n`);
        continue;
      }
      if (trimmed === "/reset") {
        const res = await runResetCommand(storage, "reset", {
          noColor: options.noColor,
        });
        console.log(`\n${res.output}\n`);
        continue;
      }
      if (trimmed.startsWith("/mode")) {
        const nextMode = trimmed.split(/\s+/)[1] as RoutingMode | undefined;
        if (
          nextMode === "heuristic" ||
          nextMode === "llm_classifier" ||
          nextMode === "cascade"
        ) {
          activeMode = nextMode;
          console.log(`\nRouting mode override set to: ${activeMode}\n`);
        } else {
          console.log(
            "\nUsage: /mode <heuristic|llm_classifier|cascade>\n"
          );
        }
        continue;
      }
      if (trimmed.startsWith("/mock")) {
        const arg = trimmed.split(/\s+/)[1];
        if (arg === "on" || arg === "true") {
          mockMode = true;
          console.log("\nSimulated mock mode: ON\n");
        } else if (arg === "off" || arg === "false") {
          mockMode = false;
          console.log("\nSimulated mock mode: OFF (uses live keys if set)\n");
        } else {
          console.log(`\nSimulated mock mode is currently: ${mockMode ? "ON" : "OFF"}\n`);
        }
        continue;
      }

      const res = await runAskCommand(
        {
          query: trimmed,
          mode: activeMode,
          mock: mockMode,
          noColor: options.noColor,
        },
        storage
      );
      console.log(`\n${res.output}\n`);
    }
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  loadEnvFiles();
  const args = parseCliArgs(process.argv.slice(2));

  if (args.command === "help") {
    console.log(formatHelp(args.noColor));
    return;
  }

  const storage = getStorageAdapter();

  if (args.command === "chat") {
    await runInteractiveRepl({
      mode: args.mode,
      mock: args.mock,
      noColor: args.noColor,
    });
    return;
  }

  if (args.command === "status") {
    const res = await runStatusCommand(storage, {
      json: args.json,
      noColor: args.noColor,
    });
    console.log(res.output);
    process.exitCode = res.exitCode;
    return;
  }

  if (args.command === "policy") {
    const res = await runPolicyCommand(storage, {
      json: args.json,
      noColor: args.noColor,
    });
    console.log(res.output);
    process.exitCode = res.exitCode;
    return;
  }

  if (args.command === "reset") {
    const res = await runResetCommand(storage, args.resetAction, {
      json: args.json,
      noColor: args.noColor,
    });
    console.log(res.output);
    process.exitCode = res.exitCode;
    return;
  }

  if (!args.query) {
    console.error('Error: missing query. Example: npm run cli -- ask "What is 2 + 2?"');
    process.exitCode = 1;
    return;
  }

  const res = await runAskCommand(
    {
      query: args.query,
      context: args.context,
      mode: args.mode,
      mock: args.mock,
      json: args.json,
      noColor: args.noColor,
    },
    storage
  );
  console.log(res.output);
  process.exitCode = res.exitCode;
}

void main();
