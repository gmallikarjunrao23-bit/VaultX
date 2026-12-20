import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, existsSync } from "node:fs";
process.umask(0o077);
if (process.env.DATA_DIR) process.chdir(process.env.DATA_DIR);
const name = process.argv[2] || "vault.db";
if (
  !/^(preview|vault|clone-[a-f0-9-]{12})\.db$/.test(name) ||
  !existsSync(name)
)
  throw Error("Specify an existing VaultX database in this directory");
mkdirSync("backups", { recursive: true, mode: 0o700 });
const path = "backups/" + Date.now() + "-" + name;
const source = new DatabaseSync(name, { readOnly: true });
await backup(source, path);
source.close();
const copy = new DatabaseSync(path, { readOnly: true });
if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
  throw Error("Backup failed integrity check");
copy.close();
console.log("Verified", path);
