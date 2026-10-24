#!/usr/bin/env node
/**
 * Starts everything for local development in one terminal:
 * Docker → local Supabase → Stripe webhook forwarding → Next.js.
 *
 *   npm run dev:all
 *
 * Ctrl+C stops Stripe and Next.js. Supabase keeps running (stop it with
 * `supabase stop`), so the next start is instant.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { UserError, log, run } from "./lib/cli.mjs";
import { ensureDockerRunning } from "./lib/docker.mjs";
import { LOCAL_ENV_PATH, readLocalEnv, writeLocalEnv } from "./lib/local-env.mjs";
import { STRIPE_EVENTS } from "./lib/stripe-events.mjs";

const PORT = "3000";
const children = [];

async function main() {
  if (!existsSync(LOCAL_ENV_PATH)) {
    throw new UserError("No hay .env.local. Ejecuta primero: npm run setup");
  }

  await ensureDockerRunning();

  if (!run("supabase", ["status"]).ok) {
    log.info("Arrancando Supabase…");
    if (!run("supabase", ["start"], { stdio: ["ignore", "ignore", "inherit"] }).ok) {
      throw new UserError("supabase start ha fallado (¿hay otro proyecto en marcha? `supabase stop` en su carpeta).");
    }
  }
  log.ok("Supabase en marcha");

  // The secret belongs to the Stripe CLI login; if it changed, the app would
  // reject every forwarded event.
  const env = readLocalEnv();
  const secret = run("stripe", ["listen", "--print-secret"]).stdout.match(/whsec_[A-Za-z0-9]+/)?.[0];
  if (!secret) {
    throw new UserError("La CLI de Stripe no responde. ¿Sesión caducada? En una ventana de Terminal: stripe login");
  }
  if (secret !== env.STRIPE_WEBHOOK_SECRET) {
    writeLocalEnv({ ...env, STRIPE_WEBHOOK_SECRET: secret });
    log.warn("El secreto del webhook había cambiado: actualizado en .env.local");
  }

  start("stripe", "stripe", [
    "listen",
    "--forward-to", `localhost:${PORT}/api/webhooks`,
    "--events", STRIPE_EVENTS.join(","),
  ]);
  start("next", "npm", ["run", "dev", "--", "--port", PORT]);

  log.ok(`App en http://localhost:${PORT} · Ctrl+C para parar`);
}

/** Runs a long-lived process, prefixing its output and hiding secrets. */
function start(name, command, args) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
  const prefix = `\x1b[2m[${name}]\x1b[0m `;

  const print = (stream) => (chunk) => {
    for (const line of chunk.toString().split("\n")) {
      if (line.trim()) stream.write(prefix + line.replace(/whsec_[A-Za-z0-9]+/g, "whsec_…") + "\n");
    }
  };
  child.stdout.on("data", print(process.stdout));
  child.stderr.on("data", print(process.stderr));

  // If one process dies, stop the other: half a dev environment is confusing.
  child.on("exit", (code) => {
    if (stopping) return;
    log.fail(`${name} se ha parado (código ${code}). Paro el resto.`);
    stop(1);
  });

  children.push(child);
}

let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGINT");
  console.log("\nParado. Supabase sigue en marcha (`supabase stop` para pararlo).");
  process.exitCode = exitCode;
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

main().catch((error) => {
  log.fail(error instanceof UserError ? error.message : error.stack);
  stop(1);
});
