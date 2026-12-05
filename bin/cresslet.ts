#!/usr/bin/env node
import * as c from "../lib/commands.ts";
import { cmdConnect } from "../lib/connect.ts";
import { createRequire } from "node:module";
import { type Args, CliError, color, parseArgs } from "../lib/util.ts";

// The package's own package.json, by name (self-reference): the same from bin/ and from the built dist/bin/.
const { version: VERSION } = createRequire(import.meta.url)("cresslet/package.json") as { version: string };

/** name → [run, usage, description] */
const COMMANDS: Record<string, [(args: Args) => Promise<void>, string, string]> = {
  new: [c.cmdNew, "new <dir> [--template react|vanilla]", "create an app from a template"],
  init: [c.cmdInit, "init [--template react|vanilla]", "create an app in the current directory"],
  templates: [c.cmdTemplates, "templates", "list templates"],
  dev: [c.cmdDev, "dev [--port 3000]", "run locally with live reload"],
  build: [c.cmdBuild, "build", "production build (dist/ + .cresslet/build/server.js)"],
  deploy: [c.cmdDeploy, "deploy [file|dir] [--artifact] [--name n] [--env staging]", "deploy an app (or to its staging), or a file or folder as an artifact"],
  promote: [c.cmdPromote, "promote [--from staging] [-y]", "production serves staging's deploy (linked repo: merged + tagged)"],
  env: [c.cmdEnv, "env [ls|seed <env>|rm <env>]", "the app's environments: staging's data from production's, delete"],
  pull: [c.cmdPull, "pull [app|url] [--dir d] [--deploy id]", "download a deploy's source"],
  logs: [c.cmdLogs, "logs [app|url] [-f] [-n 100] [--env staging]", "show server + request logs"],
  db: [c.cmdDb, "db [sql] [--env staging]", "inspect the deployed database (read-only)"],
  domains: [c.cmdDomains, "domains [add|verify|rm <domain>]", "custom domains (claimed apps)"],
  egress: [c.cmdEgress, "egress [allow <host…>|clear]", "outbound fetch allowlist (claimed apps)"],
  secrets: [c.cmdSecrets, "secrets [list|set K=V|unset K] [--env staging]", "manage server secrets (staging: overrides)"],
  inspect: [c.cmdInspect, "inspect [app|url] [--env staging]", "show app status and deploys"],
  git: [c.cmdGit, "git [status|connect <owner/repo> [--push]|sync [-m msg]]", "the app's GitHub repository (connect GitHub in the studio first)"],
  rollback: [c.cmdRollback, "rollback [deployId] [--env staging]", "serve a previous deploy"],
  open: [c.cmdOpen, "open", "open the deployed app"],
  rename: [c.cmdRename, "rename <new-name>", "a new name, so a new address (the old one stops working)"],
  delete: [c.cmdDelete, "delete [-y]", "delete the app and its data"],
  login: [c.cmdLogin, "login [--token t] [--no-browser]", "log in in the browser, or with a token from studio Settings"],
  logout: [c.cmdLogout, "logout", "log out: revoke this login's remembered agents (and a token login minted)"],
  whoami: [c.cmdWhoami, "whoami", "show the logged-in account"],
  claim: [c.cmdClaim, "claim", "attach this app to your account (no expiry, net + secrets)"],
  apps: [c.cmdApps, "apps", "list your apps"],
  artifact: [c.cmdArtifact, "artifact [ls|show|set|rename|open|rm]", "your artifacts (static HTML with who-can-open + expiry)"],
  config: [c.cmdConfig, "config [get|set|unset api <url>]", "CLI settings, e.g. the server (default https://cresslet.dev)"],
  settings: [c.cmdSettings, "settings [options]", "defaults for new artifacts: --artifact-visibility v, --artifact-keep d, --reset"],
  connect: [(a) => cmdConnect(a, VERSION), "connect [--agent <name>] [--eager]", "bridge a desktop MCP agent to an open Cresslet Studio tab"],
};

const DEPLOY_HELP = `${color.bold("deploy")} picks what to publish:
  app       a project (cresslet.json), or any other folder: public, with rollback; --dir <out> [--server <bundle.js>]
            deploys prebuilt output; --env staging deploys to its private staging (cresslet promote takes it to production)
  artifact  a single .html file, or a folder with --artifact: who can open it (--visibility private|link|public,
            default private unless changed in \`cresslet settings\`), how long it's kept (--keep <days>|forever), --title t
  Deploying the same file or folder again updates the same URL. --name <address> picks the address.`;

function help() {
  console.log(`${color.bold("cresslet")} ${VERSION} — create, run and deploy small web apps\n`);
  console.log("usage: cresslet <command> [options]\n");
  for (const [, usage, desc] of Object.values(COMMANDS)) console.log(`  ${usage.padEnd(42)} ${color.dim(desc)}`);
  console.log(`  ${"auth login|logout|status".padEnd(42)} ${color.dim("same as login, logout, whoami")}`);
  console.log(`\n${DEPLOY_HELP}`);
  console.log(`\nglobal: --api <url> (or CRESSLET_API, or "cresslet config set api <url>"), --json (machine-readable output), --app <name>`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
  help();
  process.exit(0);
}
if (cmd === "--version" || cmd === "-v") {
  console.log(VERSION);
  process.exit(0);
}
// `auth login|logout|status`: same as login / logout / whoami.
const AUTH: Record<string, string> = { login: "login", logout: "logout", status: "whoami" };
// `--help` / `-h` anywhere before `--` prints the command's usage instead of running it.
const end = rest.indexOf("--");
const wantsHelp = (end === -1 ? rest : rest.slice(0, end)).some((a) => a === "--help" || a === "-h");
let args = rest;
let name = cmd;
if (cmd === "auth") {
  const usage = "usage: cresslet auth login [--token t] [--no-browser] | logout | status";
  if (wantsHelp) {
    console.log(usage);
    process.exit(0);
  }
  name = AUTH[rest[0]];
  args = rest.slice(1);
  if (!name) {
    if (rest[0]) console.error(color.red(`unknown auth command: ${rest[0]}`));
    console.error(usage);
    process.exit(1);
  }
}
if (name === "page") name = "artifact"; // artifacts were called pages
const entry = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
if (!entry) {
  console.error(color.red(`unknown command: ${cmd}`));
  help();
  process.exit(1);
}
if (wantsHelp) {
  console.log(`usage: cresslet ${entry[1]}\n\n  ${entry[2]}`);
  if (name === "deploy") console.log(`\n${DEPLOY_HELP}`);
  process.exit(0);
}

/** Commands that act on one of an app's environments (`--env staging`); anywhere else `--env` is refused, not ignored. */
const ENV_COMMANDS = new Set(["deploy", "rollback", "logs", "db", "secrets", "inspect"]);
try {
  const parsed = parseArgs(args, { bool: ["json", "follow", "f", "yes", "y", "force", "no-browser", "no-source", "reset", "artifact", "push", "pull", "eager", "allow-insecure"] });
  if (parsed.flags.env !== undefined && !ENV_COMMANDS.has(name)) {
    throw new CliError(`--env isn't an option of ${name}`, `environments: ${[...ENV_COMMANDS].join(", ")} --env <env>; promote --from <env>; env ls|seed|rm`);
  }
  await entry[0](parsed);
} catch (e) {
  if (e instanceof CliError) {
    console.error(`${color.red("✖")} ${e.message}`);
    if (e.hint) console.error(color.dim(`  ${e.hint}`));
  } else console.error((e as Error | undefined)?.stack ?? e);
  process.exit(1);
}
