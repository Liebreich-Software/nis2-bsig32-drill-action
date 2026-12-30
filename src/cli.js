#!/usr/bin/env node
"use strict";

const { runBsig32Drill } = require("./runner.js");

function parseArgs(argv) {
  const args = {
    inputFile: "",
    outputDir: "nis2-bsig32-drill",
    nowUtc: "",
    failOnOverdue: "true",
    failOnIncomplete: "true",
    workspaceRoot: process.cwd(),
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--help" || a === "-h") args.help = true;
    else if (a === "--input" || a === "-i") args.inputFile = argv[++i] || "";
    else if (a === "--output-dir" || a === "-o") args.outputDir = argv[++i] || "nis2-bsig32-drill";
    else if (a === "--now-utc") args.nowUtc = argv[++i] || "";
    else if (a === "--fail-on-overdue") args.failOnOverdue = argv[++i] || "true";
    else if (a === "--fail-on-incomplete") args.failOnIncomplete = argv[++i] || "true";
    else if (a === "--no-fail") {
      args.failOnOverdue = "false";
      args.failOnIncomplete = "false";
    } else if (a === "--workspace") args.workspaceRoot = argv[++i] || process.cwd();
    else if (!a.startsWith("-") && !args.inputFile) args.inputFile = a;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.inputFile) {
    console.log(
      [
        "nis2-bsig32-drill — Zero-Egress German § 32 BSIG / EU NIS2 Art. 23 Incident Drill CLI",
        "",
        "Usage:",
        "  nis2-bsig32-drill --input <drill.json> [--output-dir <dir>] [--now-utc <iso>] [--fail-on-overdue true|false] [--fail-on-incomplete true|false]",
        "",
        "Exit codes: 0 = 100% complete & within SLA, 1 = breached 24h/72h SLA or missing mandatory § 32 fields, 2 = invalid JSON/timestamp/jail error.",
      ].join("\n")
    );
    process.exit(args.help ? 0 : 2);
  }

  const outcome = runBsig32Drill({
    inputFile: args.inputFile,
    outputDir: args.outputDir,
    nowUtc: args.nowUtc,
    failOnOverdue: args.failOnOverdue,
    failOnIncomplete: args.failOnIncomplete,
    writeSummary: false,
    workspaceRoot: args.workspaceRoot,
  });

  if (outcome.error) {
    console.error(`ERROR: ${outcome.error}`);
    process.exit(outcome.exitCode || 2);
  }

  process.stdout.write(outcome.markdown);
  if (outcome.exitCode !== 0) {
    console.error(`GATE FAILED: ${outcome.gateReasons.join(" | ")}`);
  }
  process.exit(outcome.exitCode);
}

main();
