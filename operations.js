import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { check, Invalid, day } from "./core.js";
let scanning = false;
export async function scanUpload(input, dir, program = "clamscan") {
  check(!scanning, "Another file is being checked. Please retry shortly.");
  check(typeof input === "string" && input.length <= 7000000, "Invalid upload");
  const data = Buffer.from(input, "base64");
  check(
    data.length > 0 && data.length <= 5000000,
    "File size must be 1 byte to 5 MB.",
  );
  scanning = true;
  try {
    await new Promise((resolve, reject) => {
      const proc = spawn(
        program,
        [
          "--database=" + join(dir, "signatures"),
          "--fail-if-cvd-older-than=7",
          "--alert-exceeds-max=yes",
          "--no-summary",
          "-",
        ],
        {
          stdio: ["pipe", "ignore", "ignore"],
          timeout: 90000,
          env: { PATH: process.env.PATH },
        },
      );
      const failed = () =>
        reject(
          new Invalid(
            "File safety check unavailable. Retry after the scanner updates.",
          ),
        );
      proc.on("error", failed);
      proc.stdin.on("error", failed);
      proc.on("close", (code) =>
        code === 0
          ? resolve()
          : code === 1
            ? reject(new Invalid("File rejected by antivirus."))
            : failed(),
      );
      proc.stdin.end(data);
    });
  } finally {
    scanning = false;
  }
}
export async function rotate(db, dir, name, now = Date.now()) {
  const folder = join(dir, "backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const files = () =>
    readdirSync(folder)
      .filter((x) => x.endsWith("-" + name) && /^\d+-/.test(x))
      .sort()
      .reverse();
  const latest = files()[0];
  if (latest && now - Number(latest.split("-")[0]) < day) return;
  const path = join(folder, now + "-" + name);
  await backup(db, path);
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    check(
      copy.prepare("pragma integrity_check").get().integrity_check === "ok",
      "Database backup integrity check failed",
    );
  } finally {
    copy.close();
  }
  for (const x of files().slice(7)) unlinkSync(join(folder, x));
}
