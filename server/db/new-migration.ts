import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);

/** UTC, to the second: the prefix is what orders the files in migrate.ts. */
const timestamp = () =>
  new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);

const slugify = (words: string[]) =>
  words
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const name = slugify(process.argv.slice(2));

if (!name) {
  console.error('[new-migration] usage: pnpm db:new "add forms archived at"');
  process.exitCode = 1;
} else {
  const filename = `${timestamp()}_${name}.sql`;
  const target = new URL(filename, MIGRATIONS_DIR);

  // wx so an existing file is never clobbered — two migrations generated in
  // the same second with the same name would otherwise silently become one.
  await writeFile(target, `-- ${filename}\n\n`, { flag: "wx" });

  console.log(`[new-migration] ${fileURLToPath(target)}`);
}
