#!/usr/bin/env node
// Usage: npm run generate:module -- products
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const raw = process.argv[2];
if (!raw || !/^[a-z][a-z0-9-]*$/.test(raw)) {
  console.error("Usage: npm run generate:module -- <kebab-case-name>");
  process.exit(1);
}
const name = raw;
const camel = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const Pascal = camel[0].toUpperCase() + camel.slice(1);
const dir = join("src", "modules", name);
if (existsSync(dir)) { console.error(`Module ${name} already exists`); process.exit(1); }
mkdirSync(dir, { recursive: true });

const files = {
  [`${name}.dto.ts`]: `export interface ${Pascal}Dto { id: string; createdAt: string }\n`,
  [`${name}.validation.ts`]: `import { z } from "zod";\nexport const create${Pascal}Schema = z.object({ name: z.string().min(1) });\n`,
  [`${name}.repository.ts`]: `// Replace with Prisma queries for production persistence.\nconst items = new Map<string, unknown>();\nexport const ${camel}Repository = {\n  all: () => [...items.values()],\n  save: (id: string, value: unknown) => { items.set(id, value); return value; },\n};\n`,
  [`${name}.service.ts`]: `import { newId } from "../../lib/store.js";\nimport { ${camel}Repository as repo } from "./${name}.repository.js";\nexport const ${camel}Service = {\n  list: () => repo.all(),\n  create: (input: { name: string }) => repo.save(newId(), { id: newId(), ...input, createdAt: new Date().toISOString() }),\n};\n`,
  [`${name}.controller.ts`]: `import type { Request, Response } from "express";\nimport { ok } from "../../middleware/index.js";\nimport { ${camel}Service } from "./${name}.service.js";\nexport const ${camel}Controller = {\n  list: async (_req: Request, res: Response) => ok(res, ${camel}Service.list()),\n  create: async (req: Request, res: Response) => ok(res, ${camel}Service.create(req.body), 201),\n};\n`,
  [`${name}.routes.ts`]: `import { Router } from "express";\nimport { asyncHandler, requireAuth, validate } from "../../middleware/index.js";\nimport { ${camel}Controller as c } from "./${name}.controller.js";\nimport * as v from "./${name}.validation.js";\nexport const ${camel}Routes = Router();\n${camel}Routes.use(requireAuth);\n${camel}Routes.get("/", asyncHandler(c.list));\n${camel}Routes.post("/", validate({ body: v.create${Pascal}Schema }), asyncHandler(c.create));\n`,
  [`${name}.test.ts`]: `import { describe, expect, it } from "vitest";\nimport { ${camel}Service } from "./${name}.service.js";\ndescribe("${name}", () => {\n  it("creates an item", () => { expect(${camel}Service.create({ name: "x" })).toBeTruthy(); });\n});\n`,
};
for (const [file, content] of Object.entries(files)) writeFileSync(join(dir, file), content);
console.log(`Created src/modules/${name}/ (${Object.keys(files).length} files)`);
console.log(`Next: mount it in src/app.ts -> v1.use("/${name}", ${camel}Routes)`);
