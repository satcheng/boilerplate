# Boilerplate: Next.js + Supabase + Stripe

Tipo: producto

Plantilla de la que parten los productos nuevos. Las reglas comunes están en
`../CLAUDE.md`. Aquí va solo lo propio de este repo; el detalle está en el
[README](README.md).

## Si este proyecto se creó desde la plantilla

Revisar este archivo al empezar:

- Cambiar el título y la descripción por los del producto.
- Comprobar el tipo (`producto` o `prototipo`).
- Borrar esta sección.

## Comandos

- `npm run setup`: configuración guiada la primera vez (Supabase local,
  precio de Stripe y `.env.local`). Se puede repetir sin problema. Ver
  [Inicio rápido](README.md#inicio-rápido-local).
- `npm run dev:all`: arranca todo en una terminal (Docker, Supabase local,
  reenvío de webhooks de Stripe y Next.js).
- `npm run lint`, `npm run typecheck` y `npm run build`: lo que pasa la CI en
  cada PR.

## Módulos

- `modules/auth` y `modules/billing`. Desde fuera solo se importa su
  `index.ts` (lo comprueba ESLint). Ver
  [Arquitectura](README.md#arquitectura-monolito-modular).
- Todavía no siguen el esquema de puertos y adaptadores de `../CLAUDE.md`:
  lo pendiente está en las issues de GitHub (`gh issue list`).

## Entornos

- `develop` es PRE y `main` es PRO, cada uno con su proyecto de Supabase y
  su webhook de Stripe (la cuenta de Stripe en modo test puede ser la misma).
  Ver [Entornos](README.md#entornos) y
  [Variables de entorno](README.md#variables-de-entorno).

## Next.js

Usa Next.js 16, con cambios respecto a versiones anteriores. Antes de
escribir código de Next, leer [AGENTS.md](AGENTS.md) y la guía en
`node_modules/next/dist/docs/`.
