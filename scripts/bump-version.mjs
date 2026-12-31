import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const bumpType = args.find(arg => !arg.startsWith("--")) ?? "patch";

if (!["patch", "minor", "major"].includes(bumpType)) {
  console.error(`Unbekannter Bump-Typ: "${bumpType}". Erlaubt: patch, minor, major.`);
  process.exit(1);
}

const versionFile = path.join(rootDir, "VERSION");
const currentRaw = fs.readFileSync(versionFile, "utf8");
const match = currentRaw.trim().match(/^(\d+)\.(\d+)\.(\d+)$/);

if (!match) {
  console.error(`Ungueltige Version in VERSION: "${currentRaw.trim()}" (erwartet X.Y.Z).`);
  process.exit(1);
}

let [major, minor, patch] = match.slice(1).map(Number);
const currentVersion = `${major}.${minor}.${patch}`;

if (bumpType === "major") {
  major += 1;
  minor = 0;
  patch = 0;
} else if (bumpType === "minor") {
  minor += 1;
  patch = 0;
} else {
  patch += 1;
}

const nextVersion = `${major}.${minor}.${patch}`;

const targets = [
  {
    file: "VERSION",
    regex: /^(\d+\.\d+\.\d+)(\r?\n?)$/,
    replace: (_m, _v, eol) => `${nextVersion}${eol}`
  },
  {
    file: "package.json",
    regex: /("version"\s*:\s*")(\d+\.\d+\.\d+)(")/,
    replace: (_m, pre, _v, post) => `${pre}${nextVersion}${post}`
  },
  {
    file: "service-worker.js",
    regex: /(const\s+CACHE\s*=\s*"punkter-v)(\d+\.\d+\.\d+)(")/,
    replace: (_m, pre, _v, post) => `${pre}${nextVersion}${post}`
  },
  {
    file: "index.html",
    regex: /(<title>Punkter\u2022\s+)(\d+\.\d+\.\d+)(<\/title>)/,
    replace: (_m, pre, _v, post) => `${pre}${nextVersion}${post}`
  },
  {
    file: "js/app.js",
    regex: /(<p class="help-version">Punkter\u2022\s+\u00b7\s+Version\s+)(\d+\.\d+\.\d+)(<\/p>)/,
    replace: (_m, pre, _v, post) => `${pre}${nextVersion}${post}`
  },
  {
    file: "README.md",
    regex: /^(# Punkter\u2022\s+)(\d+\.\d+\.\d+)/m,
    replace: (_m, pre) => `${pre}${nextVersion}`
  },
  {
    file: "NETLIFY-ANLEITUNG.txt",
    regex: /^(Punkter\u2022\s+\u2013\s+Version\s+)(\d+\.\d+\.\d+)/m,
    replace: (_m, pre) => `${pre}${nextVersion}`
  }
];

const planned = [];
for (const target of targets) {
  const fullPath = path.join(rootDir, target.file);
  const content = fs.readFileSync(fullPath, "utf8");
  if (!target.regex.test(content)) {
    console.error(`Versionseintrag nicht gefunden in: ${target.file}`);
    process.exit(1);
  }
  const updated = content.replace(target.regex, target.replace);
  planned.push({ file: target.file, fullPath, updated });
}

if (dryRun) {
  console.log(`[Dry-Run] ${currentVersion} -> ${nextVersion} (${bumpType})`);
  for (const item of planned) {
    console.log(`  OK: ${item.file}`);
  }
  process.exit(0);
}

for (const item of planned) {
  fs.writeFileSync(item.fullPath, item.updated, "utf8");
}

console.log(`Version aktualisiert: ${currentVersion} -> ${nextVersion} (${bumpType})`);
for (const item of planned) {
  console.log(`  Aktualisiert: ${item.file}`);
}
