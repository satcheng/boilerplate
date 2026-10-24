#!/usr/bin/env node
/**
 * Guided local setup for a project created from the boilerplate.
 *
 *   npm run setup
 *
 * Checks the tools, starts local Supabase, picks or creates the Stripe price,
 * asks for the restricted Stripe key and writes .env.local. Safe to re-run:
 * whatever already exists is reused. Secrets are never printed.
 *
 * Then, every day: npm run dev:all
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import {
  ask,
  askSecret,
  closePrompts,
  commandExists,
  confirm,
  log,
  parseJson,
  run,
  UserError,
} from "./lib/cli.mjs";
import { ensureDockerRunning } from "./lib/docker.mjs";
import { readLocalEnv, writeLocalEnv } from "./lib/local-env.mjs";
import { findEventDrift } from "./lib/stripe-events.mjs";

const TOTAL = 7;
const CONFIG_TOML = "supabase/config.toml";
const KEY_PERMISSIONS = [
  ["Customers", "Write"],
  ["Checkout Sessions", "Write"],
  ["Prices", "Read"],
  ["Subscriptions", "Read"],
  ["Customer portal", "Write"],
];

async function main() {
  console.log("\n\x1b[1mSetup local del proyecto\x1b[0m");

  log.step(1, TOTAL, "Herramientas");
  await checkTools();

  log.step(2, TOTAL, "Nombre del proyecto");
  const projectName = await setProjectName();

  log.step(3, TOTAL, "Supabase local");
  const supabase = startSupabase();

  const env = readLocalEnv();

  log.step(4, TOTAL, "Producto y precio en Stripe");
  const priceId = await choosePrice(projectName, env.STRIPE_PRICE_ID);

  log.step(5, TOTAL, "Clave restringida de Stripe");
  const stripeKey = await getStripeKey(env.STRIPE_SECRET_KEY, priceId);

  log.step(6, TOTAL, "Secreto del webhook local");
  const webhookSecret = getWebhookSecret();

  writeLocalEnv({
    NEXT_PUBLIC_SUPABASE_URL: supabase.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: supabase.SECRET_KEY,
    STRIPE_SECRET_KEY: stripeKey,
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    STRIPE_PRICE_ID: priceId,
  });
  log.ok(".env.local escrito (solo lo puede leer tu usuario; git lo ignora)");

  log.step(7, TOTAL, "Comprobaciones");
  verifyProject();

  console.log(`
\x1b[1m\x1b[32mListo.\x1b[0m

  Arranca todo con:   \x1b[1mnpm run dev:all\x1b[0m
  App:                http://localhost:3000
  Panel de Supabase:  ${supabase.STUDIO_URL}
  Correos de prueba:  ${supabase.MAILPIT_URL ?? supabase.INBUCKET_URL}
  Tarjeta de prueba:  4242 4242 4242 4242, fecha futura, CVC 123
`);
}

async function checkTools() {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (nodeMajor < 20) throw new UserError(`Node ${process.versions.node}: hace falta 20 o superior.`);
  log.ok(`Node ${process.versions.node}`);

  if (!existsSync("node_modules")) {
    log.info("Instalando dependencias (npm install)…");
    if (!run("npm", ["install"], { stdio: "inherit" }).ok) {
      throw new UserError("npm install ha fallado.");
    }
  }
  log.ok("Dependencias instaladas");

  for (const [command, hint] of [
    ["supabase", "brew install supabase/tap/supabase"],
    ["stripe", "brew install stripe/stripe-cli/stripe"],
    ["docker", "instala Docker Desktop: https://docs.docker.com/desktop/"],
  ]) {
    if (!commandExists(command)) throw new UserError(`Falta ${command}: ${hint}`);
  }
  log.ok("CLIs de Supabase, Stripe y Docker");

  await ensureDockerRunning();

  if (!run("stripe", ["prices", "list", "--limit", "1"]).ok) {
    throw new UserError(
      "La CLI de Stripe no tiene sesión. En una ventana de Terminal: stripe login",
    );
  }
  log.ok("CLI de Stripe con sesión");
}

async function setProjectName() {
  const config = readFileSync(CONFIG_TOML, "utf8");
  const current = config.match(/^project_id = "(.*)"$/m)?.[1];
  const fromFolder = basename(process.cwd())
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");
  const fallback = current && current !== "boilerplate" ? current : fromFolder;

  const name = await ask("Nombre del proyecto (minúsculas y guiones)", fallback);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new UserError(`Nombre no válido: ${name}`);

  if (name !== current) {
    writeFileSync(CONFIG_TOML, config.replace(/^project_id = ".*"$/m, `project_id = "${name}"`));
  }
  log.ok(`project_id = "${name}" en ${CONFIG_TOML}`);
  return name;
}

function startSupabase() {
  let status = run("supabase", ["status", "-o", "json"]);
  if (status.ok) {
    log.ok("Ya estaba en marcha");
  } else {
    log.info("Arrancando Supabase (la primera vez descarga imágenes y tarda unos minutos)…");
    const started = run("supabase", ["start"], { stdio: ["ignore", "ignore", "pipe"] });
    if (!started.ok) {
      const otherProject = /port is already allocated|already running/i.test(started.stderr);
      throw new UserError(
        otherProject
          ? "Hay otro proyecto de Supabase en marcha. Páralo con `supabase stop` en su carpeta."
          : `supabase start ha fallado:\n${started.stderr.slice(-800)}`,
      );
    }
    status = run("supabase", ["status", "-o", "json"]);
    log.ok("Supabase en marcha, con las migraciones aplicadas");
  }

  const values = parseJson(status.stdout);
  for (const key of ["API_URL", "PUBLISHABLE_KEY", "SECRET_KEY"]) {
    if (!values[key]) throw new UserError(`supabase status no devuelve ${key}`);
  }
  return values;
}

function stripeJson(args) {
  const result = run("stripe", args);
  if (!result.ok) throw new UserError(`stripe ${args.slice(0, 2).join(" ")} ha fallado:\n${result.stderr}`);
  return parseJson(result.stdout);
}

async function choosePrice(projectName, currentPriceId) {
  const prices = stripeJson([
    "prices", "list",
    "-d", "active=true",
    "-d", "type=recurring",
    "-d", "limit=20",
    "-d", "expand[]=data.product",
  ]).data.filter((price) => price.product?.active);

  const label = (price) => {
    const amount = (price.unit_amount / 100).toLocaleString("es-ES", {
      style: "currency",
      currency: price.currency,
    });
    return `${price.product.name}: ${amount}/${price.recurring.interval === "month" ? "mes" : "año"} (${price.id})`;
  };

  const current = prices.find((price) => price.id === currentPriceId);
  if (current && (await confirm(`Usar el precio actual, ${label(current)}?`))) {
    return current.id;
  }

  if (prices.length > 0) {
    log.info("Precios activos en tu cuenta de Stripe (modo test):");
    prices.forEach((price, i) => log.info(`  ${i + 1}) ${label(price)}`));
    log.info("  0) Crear uno nuevo");
    const choice = Number(await ask("Elige", "0"));
    if (choice >= 1 && choice <= prices.length) {
      log.ok(`Precio ${prices[choice - 1].id}`);
      return prices[choice - 1].id;
    }
  }

  const name = await ask("Nombre del plan", `${projectName} Pro`);
  const amount = Number((await ask("Precio en euros", "9")).replace(",", "."));
  if (!(amount > 0)) throw new UserError("El precio debe ser un número mayor que 0.");
  const interval = (await ask("Cobro mensual o anual (mes/año)", "mes")).startsWith("a") ? "year" : "month";

  const product = stripeJson([
    "products", "create",
    "-d", `name=${name}`,
    "-d", `metadata[project]=${projectName}`,
    "-d", "default_price_data[currency]=eur",
    "-d", `default_price_data[unit_amount]=${Math.round(amount * 100)}`,
    "-d", `default_price_data[recurring][interval]=${interval}`,
  ]);
  log.ok(`Creado «${name}» (${product.default_price})`);
  return product.default_price;
}

/** Returns null if the key works, or why it doesn't. */
async function checkStripeKey(key, priceId) {
  if (!/^(rk|sk)_test_[A-Za-z0-9]+$/.test(key)) {
    return key.includes("_live_")
      ? "Es una clave de modo real (live). En local usa una de test."
      : "No parece una clave de test de Stripe (rk_test_… o sk_test_…).";
  }

  const response = await fetch(`https://api.stripe.com/v1/prices/${priceId}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (response.status === 401) return "Stripe no reconoce la clave (¿revocada o mal copiada?).";
  if (response.status === 403) return "A la clave le falta el permiso Prices: Read.";
  if (response.status === 404) return "La clave es de otra cuenta de Stripe: no encuentra el precio.";
  if (!response.ok) return `Stripe ha respondido ${response.status}.`;
  return null;
}

async function getStripeKey(currentKey, priceId) {
  if (currentKey && !(await checkStripeKey(currentKey, priceId))) {
    log.ok("Se reutiliza la clave del .env.local actual");
    return currentKey;
  }

  log.info("Créala en https://dashboard.stripe.com/test/apikeys");
  log.info("→ Create restricted key → Custom, con estos permisos (el resto en None):");
  for (const [resource, permission] of KEY_PERMISSIONS) {
    log.info(`    ${resource.padEnd(18)} ${permission}`);
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    const key = await askSecret("Pega la clave");
    const problem = await checkStripeKey(key, priceId);
    if (!problem) {
      log.ok(`Clave válida (${key.slice(0, 8)}…)`);
      return key;
    }
    log.warn(problem);
  }
  throw new UserError("No se ha podido validar la clave de Stripe.");
}

function getWebhookSecret() {
  const secret = run("stripe", ["listen", "--print-secret"]).stdout.match(/whsec_[A-Za-z0-9]+/)?.[0];
  if (!secret) throw new UserError("No se ha podido obtener el secreto con `stripe listen --print-secret`.");
  log.ok("Secreto obtenido");
  return secret;
}

function verifyProject() {
  const drift = findEventDrift("modules/billing/webhooks.ts");
  if (drift.notListed.length || drift.notHandled.length) {
    log.warn(
      `La lista de eventos de scripts/lib/stripe-events.mjs no coincide con webhooks.ts ` +
        `(sin escuchar: ${drift.notListed.join(", ") || "—"}; sin manejar: ${drift.notHandled.join(", ") || "—"})`,
    );
  } else {
    log.ok("Eventos de Stripe sincronizados con el webhook");
  }

  if (!run("npx", ["tsc", "--noEmit"]).ok) throw new UserError("Hay errores de TypeScript: npx tsc --noEmit");
  log.ok("TypeScript sin errores");

  if (!run("npx", ["eslint", "app", "components", "lib", "modules", "proxy.ts"]).ok) {
    throw new UserError("Hay errores de ESLint: npm run lint");
  }
  log.ok("ESLint sin errores (incluidas las fronteras entre módulos)");
}

main()
  .catch((error) => {
    log.fail(error instanceof UserError ? error.message : error.stack);
    process.exitCode = 1;
  })
  .finally(closePrompts);
