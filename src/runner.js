"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const engine = require("./bsig32-engine.js");

function parseBool(val, defaultValue) {
  if (val === undefined || val === null || String(val).trim() === "") return defaultValue;
  const s = String(val).trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(s)) return true;
  if (["false", "0", "no", "off"].includes(s)) return false;
  return defaultValue;
}

function resolveInsideJail(targetPath, jailRoot, mustExist) {
  if (!targetPath || typeof targetPath !== "string") throw new Error("Path must be a non-empty string.");
  const realJail = fs.realpathSync(path.resolve(jailRoot));
  const candidate = path.isAbsolute(targetPath) ? path.resolve(targetPath) : path.resolve(realJail, targetPath);
  if (mustExist) {
    if (!fs.existsSync(candidate)) throw new Error(`Input file not found: ${targetPath}`);
    const realTarget = fs.realpathSync(candidate);
    const rel = path.relative(realJail, realTarget);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error(`Workspace jail violation: '${targetPath}' resolves outside workspace root.`);
    }
    return realTarget;
  }
  let probe = candidate;
  const tail = [];
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    tail.unshift(path.basename(probe));
    probe = parent;
  }
  const fullNormalized = path.resolve(fs.realpathSync(probe), ...tail);
  const rel = path.relative(realJail, fullNormalized);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Workspace jail violation: output path '${targetPath}' escapes workspace root.`);
  }
  return fullNormalized;
}

function escMd(s) {
  return String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function buildMarkdownSummary(report, sha256Hex) {
  const n = report.normalized;
  const d = report.deadlines;
  const overdue24 = d.stage24h.remaining.overdue;
  const overdue72 = d.stage72h.remaining.overdue;
  const lines = [];
  lines.push("## NIS2 / § 32 BSIG (NIS2UmsuCG) — Incident Tabletop-Drill & Fristen-Nachweis");
  lines.push("");
  if (overdue24 || overdue72) {
    lines.push(`> **MELDEFRIST ÜBERSCHRITTEN:** 24h=${d.stage24h.urgency.code} · 72h=${d.stage72h.urgency.code} — unverzügliche BSI-Meldung erforderlich!`);
  } else if (report.missingFields.length > 0) {
    lines.push(`> **Unvollständiges §-32-BSIG-Protokoll (${report.completenessPct} %):** ${report.missingFields.length} Pflichtfeld(er) fehlen: ${report.missingFields.join("; ")}.`);
  } else {
    lines.push(`> **§-32-BSIG-Nachweis vollständig (100 %) & im SLA:** BSI-Portal-JSON + CWE-1236-CSV lokal erzeugt (SHA-256: \`${sha256Hex.slice(0, 16)}...\`).`);
  }
  lines.push("");
  lines.push("| Gesetzliche Meldestufe | Rechtsgrundlage | Frist (Europe/Berlin) | Frist (UTC) | Status |");
  lines.push("|---|---|---|---|---|");
  lines.push(`| ${escMd(d.stage24h.stage)} | ${escMd(d.stage24h.clause)} | ${escMd(d.stage24h.berlin)} | \`${d.stage24h.utc}\` | **${d.stage24h.urgency.label}** (${d.stage24h.remaining.label}) |`);
  lines.push(`| ${escMd(d.stage72h.stage)} | ${escMd(d.stage72h.clause)} | ${escMd(d.stage72h.berlin)} | \`${d.stage72h.utc}\` | **${d.stage72h.urgency.label}** (${d.stage72h.remaining.label}) |`);
  lines.push(`| ${escMd(d.stage1m.stage)} | ${escMd(d.stage1m.clause)} | ${escMd(d.stage1m.berlin)} | \`${d.stage1m.utc}\` | ${d.stage1m.urgency.label} (${d.stage1m.remaining.label}) |`);
  lines.push("");
  lines.push("| Protokolldaten | Wert |");
  lines.push("|---|---|");
  lines.push(`| Referenz / Einrichtung | \`${escMd(n.incident_ref)}\` · ${escMd(n.company_name)} (${escMd(n.entity_class_label)}) |`);
  lines.push(`| BSI-Sektor / Schweregrad | ${escMd(n.sector)} · **${escMd(n.severity)}** |`);
  lines.push(`| Vollständigkeit | **${report.completenessPct} %** (${report.missingFields.length} fehlend) |`);
  lines.push(`| Lokaler SHA-256-Nachweis | \`${sha256Hex}\` |`);
  lines.push("");
  lines.push("_100 % lokal im Runner (Zero-Egress) · Technische Protokollierung, keine Rechtsberatung (§ 2 RDG). Interaktiver Browser-Meldegenerator & §-38-BSIG-Geschäftsleiter-Schulung (6/6 Audio-Module): [liebreichsoftware.com/de/nis2-24h-bsi-meldung-generator/](https://liebreichsoftware.com/de/nis2-24h-bsi-meldung-generator/) · [liebreichsoftware.com/de/nis2-geschaeftsleiter-schulung-nachweis/](https://liebreichsoftware.com/de/nis2-geschaeftsleiter-schulung-nachweis/)_");
  return lines.join("\n") + "\n";
}

function writeGithubOutput(outputFile, kv) {
  if (!outputFile) return;
  const lines = Object.entries(kv).map(([k, v]) => `${k}=${String(v ?? "").replace(/\r?\n/g, " ")}`);
  fs.appendFileSync(outputFile, lines.join("\n") + "\n", "utf8");
}

function runBsig32Drill(options) {
  const jailRoot = options.workspaceRoot || process.env.GITHUB_WORKSPACE || process.cwd();
  const outputDirRaw = options.outputDir || "nis2-bsig32-drill";
  const nowUtc = options.nowUtc && String(options.nowUtc).trim() ? String(options.nowUtc).trim() : undefined;
  const failOnOverdue = parseBool(options.failOnOverdue, true);
  const failOnIncomplete = parseBool(options.failOnIncomplete, true);
  const writeSummary = parseBool(options.writeSummary, true);
  const githubOutputPath = options.githubOutputPath || process.env.GITHUB_OUTPUT || "";
  const githubSummaryPath = options.githubSummaryPath || process.env.GITHUB_STEP_SUMMARY || "";

  let payload = options.payload;
  let safeOutputDir;
  try {
    if (payload === undefined) {
      const safeInput = resolveInsideJail(options.inputFile, jailRoot, true);
      payload = JSON.parse(fs.readFileSync(safeInput, "utf8"));
    }
    safeOutputDir = resolveInsideJail(outputDirRaw, jailRoot, false);
  } catch (err) {
    return { exitCode: 2, error: err.message };
  }

  const report = engine.evaluateIncident(payload, nowUtc);
  if (!report.valid) {
    return {
      exitCode: 2,
      error: `§ 32 BSIG validation failed: ${(report.errors || []).join(" | ")}`,
      report,
    };
  }

  const canonical = engine.buildCanonicalPayloadString(report);
  const sha256Hex = crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
  const bsiJson = engine.buildBsiPortalJson(report, sha256Hex);
  const csvContent = engine.buildSafeCsv(report, sha256Hex);
  const mdContent = buildMarkdownSummary(report, sha256Hex);

  fs.mkdirSync(safeOutputDir, { recursive: true });
  const jsonPath = path.join(safeOutputDir, "bsi-portal-report.json");
  const csvPath = path.join(safeOutputDir, "bsig32-drill-protocol.csv");
  const mdPath = path.join(safeOutputDir, "bsig32-drill-summary.md");

  fs.writeFileSync(jsonPath, JSON.stringify(bsiJson, null, 2) + "\n", "utf8");
  fs.writeFileSync(csvPath, csvContent, "utf8");
  fs.writeFileSync(mdPath, mdContent, "utf8");

  const outputs = {
    valid: "true",
    "completeness-pct": String(report.completenessPct),
    "missing-fields-count": String(report.missingFields.length),
    "stage24h-urgency": report.deadlines.stage24h.urgency.code,
    "stage72h-urgency": report.deadlines.stage72h.urgency.code,
    "stage24h-deadline-utc": report.deadlines.stage24h.utc,
    "stage72h-deadline-utc": report.deadlines.stage72h.utc,
    "stage1m-deadline-utc": report.deadlines.stage1m.utc,
    "sha256-digest": sha256Hex,
    "bsi-json-path": jsonPath,
    "csv-path": csvPath,
  };

  writeGithubOutput(githubOutputPath, outputs);
  if (writeSummary && githubSummaryPath) {
    fs.appendFileSync(githubSummaryPath, mdContent, "utf8");
  }

  const overdueHit = report.deadlines.stage24h.remaining.overdue || report.deadlines.stage72h.remaining.overdue;
  const incompleteHit = report.missingFields.length > 0;
  let exitCode = 0;
  const gateReasons = [];
  if (failOnOverdue && overdueHit) {
    exitCode = 1;
    gateReasons.push(`§ 32 BSIG statutory SLA OVERDUE (24h=${report.deadlines.stage24h.urgency.code}, 72h=${report.deadlines.stage72h.urgency.code})`);
  }
  if (failOnIncomplete && incompleteHit) {
    exitCode = 1;
    gateReasons.push(`Missing ${report.missingFields.length} mandatory § 32 BSIG field(s): ${report.missingFields.join("; ")}`);
  }

  return {
    exitCode,
    gateReasons,
    report,
    sha256Hex,
    bsiJson,
    outputs,
    jsonPath,
    csvPath,
    mdPath,
    markdown: mdContent,
  };
}

module.exports = {
  parseBool,
  resolveInsideJail,
  buildMarkdownSummary,
  runBsig32Drill,
};
