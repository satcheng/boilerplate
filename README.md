# Boilerplate: Next.js + Supabase + Stripe

Base para empezar proyectos con login, base de datos y suscripciones de pago ya funcionando. Parte de la plantilla [`with-supabase`](https://github.com/vercel/next.js/tree/canary/examples/with-supabase) de Next.js y se despliega en Vercel.

Probado de principio a fin (registro, pago, portal y cancelación) en local y en producción, en octubre de 2026.

## Qué incluye

| Pieza | Dónde |
|---|---|
| Login, registro y recuperación de contraseña (Supabase Auth) | `app/auth/`, `components/*-form.tsx` |
| Página protegida de ejemplo | `app/protected/` |
| Pago de suscripción con Stripe Checkout | `app/api/checkout/route.ts` |
| Portal de cliente de Stripe (gestionar y cancelar) | `app/api/portal/route.ts` |
| Webhooks que sincronizan Stripe con Supabase | `app/api/webhooks/route.ts` |
| Sección de facturación (estado de la suscripción) | `components/billing-section.tsx` |
| Tablas `customers` y `subscriptions`, con RLS | `supabase/migrations/` |

## Requisitos

- Node, Docker Desktop, Supabase CLI, Stripe CLI, Vercel CLI y GitHub CLI, con sesión iniciada en cada una.
- Cuentas de Supabase, Stripe, Vercel y GitHub. En un proyecto para un cliente, **la cuenta de Stripe debe ser del cliente**.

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
```

Cambia `project_id` en `supabase/config.toml` por el nombre del proyecto.

### 2. Supabase en la nube

1. Crea el proyecto en https://supabase.com/dashboard/new (región de la UE).
2. Enlázalo y aplica las migraciones:
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```

### 3. Stripe

1. Crea el producto y su precio recurrente.
2. Crea la clave restringida con los permisos de la tabla anterior.

### 4. Probar en local

```bash
supabase start          # Supabase en Docker; aplica las migraciones
stripe listen --forward-to localhost:3000/api/webhooks \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed
npm run dev
```

- Crea `.env.local` con las variables locales. Nunca se sube a git.
- Desde la CLI de Stripe 1.55, `stripe listen` **exige `--events`**.
- Supabase local no pide confirmar el correo. El buzón de prueba está en http://127.0.0.1:54324.
- Tarjeta de prueba: `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC.

### 5. Desplegar en Vercel

1. En https://vercel.com/new, importa el repositorio, sin variables de entorno ni integraciones.
2. Enlaza la carpeta y carga las variables de producción:
   ```bash
   vercel link --project <nombre>
   printf '%s' "<valor>" | vercel env add <VARIABLE> production
   ```
3. Crea el webhook de Stripe hacia `https://<dominio>/api/webhooks`, con los mismos 9 eventos, y guarda su secreto en `STRIPE_WEBHOOK_SECRET`.
4. Vuelve a desplegar: `vercel deploy --prod`. A partir de aquí, cada `git push` a `main` despliega solo.

### 6. URLs de autenticación en Supabase

En Authentication → URL Configuration:

- **Site URL:** `https://<dominio>`
- **Redirect URLs:** `https://<dominio>/**`

Sin esto, el enlace del correo de confirmación lleva a `localhost`.

### 7. Recorrido de comprobación

Registro → confirmar correo → login → **Subscribe** → pagar → «Status: active» → **Manage subscription** → cancelar → «Cancels on …».

## Notas

- El portal de Stripe programa las cancelaciones con `cancel_at`, no con `cancel_at_period_end`. El webhook guarda los dos campos.
- Las fechas se muestran en `es-ES` y con la hora de `Europe/Madrid` (`components/billing-section.tsx`), porque en Vercel el servidor usa inglés y UTC.
- Las tablas propias de cada proyecto van en el esquema `public`, con su propia migración en `supabase/migrations/`.
- Sin probar todavía: pago rechazado, fin real de una suscripción y volver a suscribirse tras cancelar.
