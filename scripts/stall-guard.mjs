#!/usr/bin/env node
// Stall guard for long build / test steps (Phase 6: a `next build` once hung 11 hours without printing anything).
//
//   node scripts/stall-guard.mjs --step build [--minutes 10] [--log file] [--dry] -- npm run build
//   (--dry: on a stall, only list what would be stopped and cleared; for testing the guard itself)
//
// Runs the command in this repository, copying its output to the console (and to --log). If the command prints
// nothing for --minutes (default 10), it logs "stalled at <step>", stops the command with its child processes, stops
// every other process started from THIS repository (its absolute path is in the process's command line; never other
// projects' processes), clears .next and the NEXT_DIST_DIR build folder, and runs the command once more. A second stall
// stops with exit code 3 and the line "STALLED TWICE at <step>": report it instead of waiting.
// Start long-running servers with an absolute path (e.g. `node --env-file=.env "<repo>/.next-verify/standalone/server.js"`)
// so the guard can recognise them as this project's.
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
if (sep < 0 || sep === argv.length - 1) {
  console.error('usage: node scripts/stall-guard.mjs --step <name> [--minutes 10] [--log <file>] -- <command…>');
  process.exit(2);
}
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && i < sep ? argv[i + 1] : dflt;
};
const step = opt("step", "step");
const limitMs = Number(opt("minutes", "10")) * 60_000;
const log = opt("log", null);
// one argument = a shell command line as written; several = quoted where needed (spaces, quotes, shell characters)
const quote = (a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const rest = argv.slice(sep + 1);
const command = rest.length === 1 ? rest[0] : rest.map(quote).join(" ");
const dry = argv.slice(0, sep).includes("--dry");
const say = (line) => {
  console.log(line);
  if (log) appendFileSync(log, `${line}\n`);
};

/** Processes whose command line names this repository (Windows: CIM; elsewhere: ps). Never this guard itself. */
function projectProcesses() {
  const me = new Set([process.pid, process.ppid]);
  const needles = [REPO, REPO.replace(/\\/g, "/")].map((s) => s.toLowerCase());
  let rows = [];
  try {
    if (process.platform === "win32") {
      const out = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine } | ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      rows = out.split(/\r?\n/).filter(Boolean).map((l) => l.split("\t"));
    } else {
      const out = execFileSync("ps", ["-eo", "pid=,args="], { encoding: "utf8" });
      rows = out.split("\n").filter(Boolean).map((l) => l.trim().split(/\s+(.*)/).slice(0, 2));
    }
  } catch {
    return [];
  }
  return rows
    .map(([pid, cmd]) => ({ pid: Number(pid), cmd: cmd ?? "" }))
    .filter((p) => p.pid && !me.has(p.pid) && needles.some((n) => p.cmd.toLowerCase().includes(n)));
}

function killTree(pid) {
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore" });
    else process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      /* already gone */
    }
  }
}

function cleanup(child) {
  if (child?.pid) killTree(child.pid); // the stalled command itself, always
  for (const p of projectProcesses()) {
    say(`  ${dry ? "would stop" : "stopping"} ${p.pid} ${p.cmd.slice(0, 110)}`);
    if (!dry) killTree(p.pid);
  }
  for (const dir of new Set([".next", process.env.NEXT_DIST_DIR || ".next-verify"])) {
    const target = resolve(REPO, dir);
    if (!target.startsWith(REPO)) continue; // only folders inside this repository
    if (!dry) rmSync(target, { recursive: true, force: true });
    say(`  ${dry ? "would clear" : "cleared"} ${dir}`);
  }
}

function runOnce() {
  return new Promise((done) => {
    const child = spawn(command, { cwd: REPO, shell: true, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
    let last = Date.now();
    const out = (chunk) => {
      last = Date.now();
      process.stdout.write(chunk);
      if (log) appendFileSync(log, chunk);
    };
    child.stdout.on("data", out);
    child.stderr.on("data", out);
    const timer = setInterval(() => {
      if (Date.now() - last < limitMs) return;
      clearInterval(timer);
      say(`${new Date().toISOString()} stalled at ${step} (no output for ${limitMs / 60_000} min)`);
      cleanup(child);
      done("stalled");
    }, 5_000);
    child.on("close", (code) => {
      clearInterval(timer);
      done(code ?? 1);
    });
  });
}

if (log) writeFileSync(log, "");
let result = await runOnce();
if (result === "stalled") {
  say(`retrying ${step} once`);
  result = await runOnce();
  if (result === "stalled") {
    say(`STALLED TWICE at ${step}: stopping. Report it instead of waiting.`);
    process.exit(3);
  }
}
process.exit(typeof result === "number" ? result : 1);
