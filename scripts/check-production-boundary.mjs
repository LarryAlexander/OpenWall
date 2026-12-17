import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distributionRoot = resolve(repositoryRoot, "dist");
const forbiddenMarkers = [
  "demo-openwall",
  "openwall-firebase-emulator-prototype",
  "VITE_OPENWALL_FIREBASE_EMULATOR",
  "127.0.0.1:9190",
  "127.0.0.1:8280",
  "127.0.0.1:5020",
  "Advance grace deadline and delete cloud copy",
  "Emulator test controls",
  "Household recovery phrase",
  "Cloud copy deleted",
];

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return collectFiles(path);
    return entry.isFile() ? [path] : [];
  }));
  return nested.flat();
}

let files;
try {
  files = await collectFiles(distributionRoot);
} catch (error) {
  console.error("Production boundary check could not read dist/. Run pnpm build to create the distribution first.");
  throw error;
}

const violations = [];
for (const file of files) {
  const contents = await readFile(file, "utf8");
  for (const marker of forbiddenMarkers) {
    if (contents.includes(marker)) violations.push(`${relative(repositoryRoot, file)} contains ${JSON.stringify(marker)}`);
  }
}

if (violations.length > 0) {
  console.error("Production bundle contains Firebase emulator-only configuration:");
  for (const violation of violations) console.error(`- ${violation}`);
  process.exitCode = 1;
} else {
  console.log("Production boundary check passed: no Firebase emulator identifiers, flag, endpoints, or test-control UI in dist/.");
}
