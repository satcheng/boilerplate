# Boilerplate: Next.js + Supabase + Stripe

Base para empezar proyectos con login, base de datos y suscripciones de pago ya funcionando. Parte de la plantilla [`with-supabase`](https://github.com/vercel/next.js/tree/canary/examples/with-supabase) de Next.js y se despliega en Vercel.

Probado de principio a fin (registro, pago, portal y cancelación) en local y en producción, en octubre de 2026.

## Inicio rápido (local)

```bash
gh repo create <nombre> --private --template satcheng/boilerplate --clone
cd <nombre>
npm run setup      # asistente: Supabase local, precio de Stripe, clave y .env.local
npm run dev:all    # Supabase + webhooks de Stripe + app en http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `npm run setup` | Comprueba las herramientas, pone el nombre del proyecto, arranca Supabase local, elige o crea el precio en Stripe, pide la clave restringida (sin mostrarla) y la valida, obtiene el secreto del webhook y escribe `.env.local`. Termina pasando TypeScript y ESLint. Se puede repetir: reutiliza lo que ya existe |
| `npm run dev:all` | Abre Docker si hace falta, arranca Supabase, `stripe listen` con los eventos de `scripts/lib/stripe-events.mjs` y la app. Si el secreto del webhook ha cambiado, actualiza `.env.local`. Ctrl+C para Stripe y la app; Supabase sigue (`supabase stop`) |
| `npm run typecheck` | Genera los tipos de las rutas (`next typegen`) y pasa TypeScript |

Requisitos: Docker Desktop y las CLIs de Supabase y Stripe con sesión iniciada (`stripe login`).

La CI (`.github/workflows/ci.yml`) pasa lint, type-check y build en cada PR y en cada push a `develop` y `main`. No se fusiona un PR con la CI en rojo.

## Qué incluye

| Pieza | Dónde |
|---|---|
| Login, registro y recuperación de contraseña (Supabase Auth) | `modules/auth/` y páginas en `app/auth/` |
| Página protegida de ejemplo | `app/protected/` |
| Pago de suscripción con Stripe Checkout | `modules/billing/checkout.ts` |
| Portal de cliente de Stripe (gestionar y cancelar) | `modules/billing/portal.ts` |
| Webhooks que sincronizan Stripe con Supabase | `modules/billing/webhooks.ts` |
| Sección de facturación (estado de la suscripción) | `modules/billing/ui/billing-section.tsx` |
| Tablas `customers` y `subscriptions`, con RLS | `supabase/migrations/` |

## Arquitectura: monolito modular

Una sola app y un solo despliegue, con el código organizado por **módulos de negocio**.

```
modules/
  auth/      index.ts (API pública), session.ts, ui/
  billing/   index.ts (API pública), checkout.ts, portal.ts, webhooks.ts, subscriptions.ts, stripe.ts, ui/
lib/         código compartido: clientes de Supabase, utilidades
components/  componentes compartidos (components/ui) y de la plantilla
app/         rutas y páginas finas que llaman a la API pública de los módulos
```

| Regla | Ejemplo |
|---|---|
| Fuera de un módulo, solo se importa su `index.ts` | ✅ `import { startCheckout } from "@/modules/billing"` · ❌ `from "@/modules/billing/stripe"` |
| Un módulo puede usar la API pública de otro, nunca sus tripas | ✅ `from "@/modules/auth"` · ❌ `from "../auth/session"` |
| Dentro de un módulo, imports relativos | `import { getStripe } from "./stripe"` |
| `lib/` y `components/ui` no dependen de ningún módulo | Son la base común |
| Las rutas de `app/` no tienen lógica de negocio | Leen la petición, llaman al módulo y responden |

ESLint lo hace cumplir (`import/no-restricted-paths` en `eslint.config.mjs`). La regla se genera sola para cada carpeta de `modules/`, así que un módulo nuevo solo necesita su carpeta y su `index.ts`.

Al importar el `index.ts` de un módulo, se cargan todas sus exportaciones, incluido el código solo de servidor. Por eso un componente de cliente (`"use client"`) no debe importar la API pública de un módulo. Si hiciera falta, se añade un segundo punto de entrada (`client.ts`) solo con lo de cliente. Cada `index.ts` importa `server-only`, así que si un componente de cliente lo importa, el build falla.

Las tablas siguen en el esquema `public`. Si un módulo necesita sus datos aislados (para separarlo en el futuro), se le da su propio esquema de Postgres.

## Requisitos

- Node 24, Docker Desktop, Supabase CLI, Stripe CLI, Vercel CLI y GitHub CLI, con sesión iniciada en cada una.
- Cuentas de Supabase, Stripe, Vercel y GitHub. En un proyecto para un cliente, **la cuenta de Stripe debe ser del cliente**.

## Entornos

Cada proyecto tiene dos entornos desplegados, cada uno con su propia infraestructura salvo Stripe, que puede compartirse en modo test.

| Pieza | Pre | Pro |
|---|---|---|
| Rama de git | `develop` (rama por defecto) | `main` |
| Vercel | Mismo proyecto, entorno **Preview** limitado a la rama `develop` | Mismo proyecto, entorno **Production** |
| URL | `<proyecto>-git-develop-<equipo>.vercel.app` | `<proyecto>.vercel.app` o dominio propio |
| Supabase | Proyecto `<proyecto>-pre` | Proyecto `<proyecto>` |
| Stripe | Modo test, webhook propio | Modo test (live al cobrar de verdad), webhook propio |

Flujo: una rama por issue creada desde `develop` (`feat/...`, `fix/...`), PR a `develop` (despliega pre), se prueba en su URL y, cuando funciona, se fusiona `develop` en `main` (despliega pro). Nunca se hace commit directamente en `develop` ni en `main`.

Si los dos entornos comparten la cuenta de Stripe, cada evento llega a los dos webhooks. El webhook ignora (con respuesta 200) los eventos de clientes que no están en su base de datos, así que no se pisan.

## Variables de entorno

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Local: `supabase status`. Nube: `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `supabase status` o `supabase projects api-keys` |
| `SUPABASE_SECRET_KEY` | Igual. En la nube, con **`--reveal`**: sin esa opción sale enmascarada y Supabase la rechaza |
| `STRIPE_SECRET_KEY` | Clave restringida (`rk_test_…`) creada en el Dashboard de Stripe (ver abajo) |
| `STRIPE_WEBHOOK_SECRET` | Local: `stripe listen --print-secret`. Producción: el secreto del webhook al crearlo |
| `STRIPE_PRICE_ID` | El precio recurrente del producto en Stripe (`price_…`) |

### Permisos de la clave restringida de Stripe

Developers → API keys → Create restricted key → **Custom**:

| Recurso | Permiso |
|---|---|
| Customers | Write |
| Checkout Sessions | Write |
| Prices | Read |
| Subscriptions | Read |
| Customer portal | Write |

## Proyecto nuevo a partir de este boilerplate

### 1. Copiar el código

```bash
gh repo create <nombre> --private --template satcheng/boilerplate --clone
cd <nombre>
npm install
git checkout -b develop && git push -u origin develop
gh repo edit --default-branch develop
```

Cambia `project_id` en `supabase/config.toml` por el nombre del proyecto.

### 2. Supabase en la nube (una vez por entorno)

1. Crea `<nombre>` (pro) y `<nombre>-pre` en https://supabase.com/dashboard/new, en una región de la UE. El plan gratuito solo admite dos proyectos activos.
2. Enlaza cada uno y aplica las migraciones:
   ```bash
   supabase link --project-ref <ref-pre> && supabase db push
   supabase link --project-ref <ref-pro> && supabase db push
   ```
   Para trabajar después en local, deja enlazado el de pre.

### 3. Stripe

1. Crea el producto y su precio recurrente.
2. Crea la clave restringida con los permisos de la tabla anterior.

### 4. Probar en local

```bash
npm run setup
npm run dev:all
```

- `.env.local` nunca se sube a git.
- Desde la CLI de Stripe 1.55, `stripe listen` **exige `--events`**; `dev:all` ya los pasa. Si añades un evento en `modules/billing/webhooks.ts`, añádelo también a `scripts/lib/stripe-events.mjs` (el setup avisa si no coinciden).
- Supabase local no pide confirmar el correo. El buzón de prueba está en http://127.0.0.1:54324.
- Tarjeta de prueba: `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC.

### 5. Desplegar en Vercel

1. En https://vercel.com/new, importa el repositorio, sin variables de entorno ni integraciones.
2. Enlaza la carpeta y carga las 6 variables en cada entorno. Las de pre van limitadas a la rama `develop`:
   ```bash
   vercel link --project <nombre>
   printf '%s' "<valor>" | vercel env add <VARIABLE> production
   printf '%s' "<valor>" | vercel env add <VARIABLE> preview develop
   ```
3. Pre está protegido con login de Vercel y Stripe no puede saltárselo. En Settings → Deployment Protection → **Protection Bypass for Automation**, genera un secreto.
4. Crea un webhook de Stripe por entorno, con los eventos de `scripts/lib/stripe-events.mjs`, y guarda cada secreto en su `STRIPE_WEBHOOK_SECRET`:
   - Pro: `https://<dominio>/api/webhooks`
   - Pre: `https://<proyecto>-git-develop-<equipo>.vercel.app/api/webhooks?x-vercel-protection-bypass=<secreto>`
5. Vuelve a desplegar los dos entornos. A partir de aquí, cada fusión en `develop` o en `main` despliega sola.

### 6. URLs de autenticación en Supabase (en cada proyecto)

En Authentication → URL Configuration:

- **Site URL:** la URL de ese entorno
- **Redirect URLs:** la misma URL seguida de `/**`

Sin esto, el enlace del correo de confirmación lleva a `localhost`.

### 7. Recorrido de comprobación (en pre y en pro)

Registro → confirmar correo → login → **Subscribe** → pagar → «Status: active» → **Manage subscription** → cancelar → «Cancels on …».

## Notas

- El portal de Stripe programa las cancelaciones con `cancel_at`, no con `cancel_at_period_end`. El webhook guarda los dos campos.
- Las fechas se muestran en `es-ES` y con la hora de `Europe/Madrid` (`components/billing-section.tsx`), porque en Vercel el servidor usa inglés y UTC.
- Las tablas propias de cada proyecto van en el esquema `public`, con su propia migración en `supabase/migrations/`.
- Sin probar todavía: pago rechazado, fin real de una suscripción y volver a suscribirse tras cancelar.
