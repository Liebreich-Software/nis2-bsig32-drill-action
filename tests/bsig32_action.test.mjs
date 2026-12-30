import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const engine = require(path.join(ROOT, "src", "bsig32-engine.js"));
const { runBsig32Drill } = require(path.join(ROOT, "src", "runner.js"));

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("1. GREEN: 100% complete § 32 BSIG tabletop drill emits BSI JSON, CWE-1236 CSV & SHA-256", () => {
  const ws = mkTmp("bsig-pass-");
  fs.copyFileSync(path.join(ROOT, "examples", "ransomware_drill_pass.json"), path.join(ws, "drill.json"));
  const ghOut = path.join(ws, "gh_out.txt");
  const ghSum = path.join(ws, "gh_sum.md");

  const res = runBsig32Drill({
    inputFile: "drill.json",
    workspaceRoot: ws,
    outputDir: "out",
    nowUtc: "2026-12-30T04:00:00Z",
    failOnOverdue: "true",
    failOnIncomplete: "true",
    githubOutputPath: ghOut,
    githubSummaryPath: ghSum,
  });

  assert.equal(res.exitCode, 0);
  assert.equal(res.report.completenessPct, 100);
  assert.equal(res.report.missingFields.length, 0);
  assert.equal(res.report.deadlines.stage24h.utc, "2026-12-31T00:00:00.000Z");
  assert.equal(res.report.deadlines.stage72h.utc, "2027-01-02T00:00:00.000Z");
  assert.equal(res.report.deadlines.stage1m.utc, "2027-02-02T00:00:00.000Z");
  assert.match(res.sha256Hex, /^[0-9a-f]{64}$/);

  const bsi = JSON.parse(fs.readFileSync(res.jsonPath, "utf8"));
  assert.equal(bsi.sha256_integrity_digest, res.sha256Hex);
  assert.match(fs.readFileSync(ghOut, "utf8"), /completeness-pct=100/);
  assert.ok(fs.readFileSync(ghSum, "utf8").includes("§-32-BSIG-Nachweis vollständig (100 %)"));
  fs.rmSync(ws, { recursive: true, force: true });
});

test("2. GREEN: 1-Month Abschlussbericht clamps non-leap 2027-02-28 & leap 2028-02-29 accurately", () => {
  assert.equal(engine.addCalendarMonthUtc(new Date("2027-01-31T10:00:00Z")).toISOString(), "2027-02-28T10:00:00.000Z");
  assert.equal(engine.addCalendarMonthUtc(new Date("2028-01-31T10:00:00Z")).toISOString(), "2028-02-29T10:00:00.000Z");
});

test("3. RED: Breached 24h/72h SLA AND missing mandatory § 32 fields fail gate (exitCode=1)", () => {
  const ws = mkTmp("bsig-red-");
  fs.copyFileSync(path.join(ROOT, "examples", "breached_sla_incomplete_drill.json"), path.join(ws, "bad.json"));
  const res = runBsig32Drill({
    inputFile: "bad.json",
    workspaceRoot: ws,
    outputDir: "out",
    nowUtc: "2026-12-30T04:00:00Z",
    failOnOverdue: "true",
    failOnIncomplete: "true",
  });

  assert.equal(res.exitCode, 1);
  assert.equal(res.report.deadlines.stage24h.urgency.code, "OVERDUE");
  assert.equal(res.report.deadlines.stage72h.urgency.code, "OVERDUE");
  assert.equal(res.report.missingFields.length, 2);
  assert.equal(res.gateReasons.length, 2);
  fs.rmSync(ws, { recursive: true, force: true });
});

test("4. RED: Missing or future discovery timestamp fails closed (exitCode=2)", () => {
  const ws = mkTmp("bsig-ts-");
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "ransomware_drill_pass.json"), "utf8"));
  assert.equal(runBsig32Drill({ payload: { ...base, discoveryIso: "" }, workspaceRoot: ws, outputDir: "o1" }).exitCode, 2);
  assert.equal(
    runBsig32Drill({ payload: { ...base, discoveryIso: "2027-06-01T00:00:00Z" }, workspaceRoot: ws, outputDir: "o2", nowUtc: "2026-12-30T04:00:00Z" }).exitCode,
    2
  );
  fs.rmSync(ws, { recursive: true, force: true });
});

test("5. RED -> GREEN: CWE-1236 formula injection neutralized in semicolon CSV protocol", () => {
  const ws = mkTmp("bsig-cwe-");
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "ransomware_drill_pass.json"), "utf8"));
  const res = runBsig32Drill({
    payload: { ...base, companyName: "=CMD|' /C calc'!A0", containment: "@HYPERLINK(1)" },
    workspaceRoot: ws,
    outputDir: "out",
    nowUtc: "2026-12-30T04:00:00Z",
  });
  const csv = fs.readFileSync(res.csvPath, "utf8");
  assert.ok(csv.includes("'=CMD|' /C calc'!A0"));
  assert.ok(csv.includes("'@HYPERLINK(1)"));
  assert.equal(/;=CMD\|/.test(csv), false);
  fs.rmSync(ws, { recursive: true, force: true });
});

test("6. RED: Workspace jail (fs.realpathSync) blocks .. traversal and symlink escapes (exitCode=2)", () => {
  const parent = mkTmp("bsig-jail-");
  const ws = path.join(parent, "ws");
  fs.mkdirSync(ws);
  const outside = path.join(parent, "outside.json");
  fs.copyFileSync(path.join(ROOT, "examples", "ransomware_drill_pass.json"), outside);
  fs.symlinkSync(outside, path.join(ws, "link.json"));

  assert.equal(runBsig32Drill({ inputFile: "../outside.json", workspaceRoot: ws, outputDir: "out" }).exitCode, 2);
  assert.equal(runBsig32Drill({ inputFile: "link.json", workspaceRoot: ws, outputDir: "out" }).exitCode, 2);
  fs.copyFileSync(outside, path.join(ws, "ok.json"));
  assert.equal(runBsig32Drill({ inputFile: "ok.json", workspaceRoot: ws, outputDir: "../out" }).exitCode, 2);
  fs.rmSync(parent, { recursive: true, force: true });
});

test("7. GREEN: CLI end-to-end exit codes (drill pass=0, breached SLA=1)", () => {
  const ws = mkTmp("bsig-cli-");
  const cli = path.join(ROOT, "src", "cli.js");
  fs.copyFileSync(path.join(ROOT, "examples", "ransomware_drill_pass.json"), path.join(ws, "ok.json"));
  fs.copyFileSync(path.join(ROOT, "examples", "breached_sla_incomplete_drill.json"), path.join(ws, "bad.json"));

  const outOk = execFileSync(process.execPath, [
    cli, "--input", "ok.json", "--workspace", ws, "--output-dir", "out-ok", "--now-utc", "2026-12-30T04:00:00Z",
  ], { encoding: "utf8" });
  assert.ok(outOk.includes("§-32-BSIG-Nachweis vollständig (100 %)"));

  let rc = 0;
  try {
    execFileSync(process.execPath, [
      cli, "--input", "bad.json", "--workspace", ws, "--output-dir", "out-bad", "--now-utc", "2026-12-30T04:00:00Z",
    ], { encoding: "utf8", stdio: "pipe" });
  } catch (err) {
    rc = err.status;
  }
  assert.equal(rc, 1);
  fs.rmSync(ws, { recursive: true, force: true });
});

test("8. RED -> GREEN: Zero-egress static audit (0 network APIs in src/)", () => {
  const srcDir = path.join(ROOT, "src");
  for (const f of fs.readdirSync(srcDir)) {
    const code = fs.readFileSync(path.join(srcDir, f), "utf8");
    for (const bad of [/\bfetch\s*\(/, /node:https?/, /require\(["']https?["']\)/, /XMLHttpRequest/, /net\.connect/]) {
      assert.equal(bad.test(code), false, `Forbidden network primitive ${bad} in src/${f}`);
    }
  }
});
