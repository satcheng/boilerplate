import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** An expected failure: its message tells the user what to do. */
export class UserError extends Error {}

export const log = {
  step: (n, total, message) =>
    console.log(`\n\x1b[1m[${n}/${total}] ${message}\x1b[0m`),
  ok: (message) => console.log(`  \x1b[32m✓\x1b[0m ${message}`),
  info: (message) => console.log(`  ${message}`),
  warn: (message) => console.log(`  \x1b[33m!\x1b[0m ${message}`),
  fail: (message) => console.error(`  \x1b[31m✗\x1b[0m ${message}`),
};

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  return {
    ok: result.status === 0,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

export function commandExists(command) {
  return run(command, ["--version"]).ok;
}

/** Parses JSON from CLI output that may start or end with notices. */
export function parseJson(text) {
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (start === -1 || end < start) {
    throw new Error("No JSON in command output");
  }
  return JSON.parse(text.slice(start, end + 1));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// One readline interface for every prompt. Lines are queued, so answers typed
// (or piped) while a long command runs aren't lost. Echo goes through
// `promptOutput`, which `muted` silences so secrets aren't shown when pasted.
let prompt;
let muted = false;
let closed = false;
const lines = [];
const waiting = [];

const promptOutput = new Writable({
  write(chunk, encoding, callback) {
    if (!muted) process.stdout.write(chunk, encoding);
    callback();
  },
});

function nextLine() {
  if (!prompt) {
    prompt = createInterface({
      input: process.stdin,
      output: promptOutput,
      terminal: Boolean(process.stdin.isTTY),
    });
    prompt.on("line", (line) => {
      const resolve = waiting.shift();
      if (resolve) resolve(line);
      else lines.push(line);
    });
    prompt.on("close", () => {
      closed = true;
      for (const resolve of waiting.splice(0)) resolve("");
    });
  }

  if (lines.length > 0) return Promise.resolve(lines.shift());
  if (closed) return Promise.resolve("");
  return new Promise((resolve) => waiting.push(resolve));
}

export async function ask(question, fallback = "") {
  const suffix = fallback ? ` [${fallback}]` : "";
  process.stdout.write(`  ${question}${suffix}: `);
  const answer = (await nextLine()).trim();
  if (!process.stdin.isTTY) process.stdout.write(`${answer}\n`);
  return answer || fallback;
}

export async function askSecret(question) {
  process.stdout.write(`  ${question} (no se verá al pegarla): `);
  muted = true;
  const answer = await nextLine();
  muted = false;
  process.stdout.write("\n");
  return answer.trim();
}

export async function confirm(question, fallback = true) {
  const answer = await ask(`${question} (s/n)`, fallback ? "s" : "n");
  return /^(s|si|sí|y|yes)$/i.test(answer);
}

export function closePrompts() {
  prompt?.close();
}

/** Reads KEY=value lines; comments and blank lines are ignored. */
export function readEnv(path) {
  const env = {};
  if (!existsSync(path)) return env;

  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

/** Writes sections of KEY=value lines, readable only by the current user. */
export function writeEnv(path, sections) {
  const text = sections
    .map(({ title, values }) =>
      [`# ${title}`, ...Object.entries(values).map(([k, v]) => `${k}=${v ?? ""}`)].join("\n"),
    )
    .join("\n\n");

  writeFileSync(path, `${text}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}
