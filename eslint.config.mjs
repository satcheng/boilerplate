import { readdirSync } from "fs";
import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

// Modular monolith boundaries. Each folder in modules/ is a module, and other
// code may only use it through its public API (modules/<name>/index.ts).
// Shared code (lib/, components/ui) can't depend on any module.
const modules = readdirSync(`${__dirname}/modules`, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const publicApis = modules.map((name) => `./${name}/index.ts`);
const message =
  'Import other modules only through their public API ("@/modules/<name>").';

const boundaryZones = [
  ...modules.map((name) => ({
    target: `./modules/${name}`,
    from: "./modules",
    except: [`./${name}`, ...publicApis],
    message,
  })),
  {
    target: ["./app", "./components", "./proxy.ts"],
    from: "./modules",
    except: publicApis,
    message,
  },
  {
    target: "./lib",
    from: "./modules",
    message: "Shared code in lib/ can't depend on modules.",
  },
];

const eslintConfig = [
  // Generated files: build output and Next.js type definitions.
  { ignores: [".next/**", "out/**", "build/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "import/no-restricted-paths": ["error", { zones: boundaryZones }],
    },
  },
];

export default eslintConfig;
