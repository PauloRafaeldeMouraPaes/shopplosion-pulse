#!/usr/bin/env node
"use strict";

// Integrity checks for the capture kit of each category pilot registered in pilots.json (one run per pilot).
// Uses only checked-in files and Node built-ins; never downloads or fabricates observations.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = process.cwd();
const { loadPilots, getPilot, pilotArg } = require("./lib/pilot-config.js");
if (!pilotArg(process.argv.slice(2))) {
  let worst = 0;
  for (const p of loadPilots(ROOT)) {
    const r = require("node:child_process").spawnSync(process.execPath, [__filename, "--pilot", p.key], { stdio: "inherit" });
    worst = Math.max(worst, r.status === null ? 1 : r.status);
  }
  process.exit(worst);
}
const PILOT = getPilot(pilotArg(process.argv.slice(2)), ROOT);
const KIT = PILOT.kit;
const errors = [];
const checks = [];

function parseCsv(text, label) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (quoted) errors.push(`${label}: unterminated quoted CSV field`);
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") rows.pop();
  if (!rows.length) { errors.push(`${label}: empty CSV`); return { headers: [], records: [] }; }
  const headers = rows[0];
  if (new Set(headers).size !== headers.length) errors.push(`${label}: duplicate header`);
  const records = rows.slice(1).map((values, index) => {
    if (values.length !== headers.length) errors.push(`${label}: row ${index + 2} has ${values.length} fields; expected ${headers.length}`);
    return Object.fromEntries(headers.map((key, i) => [key, values[i] ?? ""]));
  });
  return { headers, records };
}

function readCsv(relativePath) {
  const full = path.resolve(ROOT, relativePath);
  if (!full.startsWith(ROOT + path.sep)) {
    errors.push(`${relativePath}: path escapes repository root`);
    return { headers: [], records: [] };
  }
  try { return parseCsv(fs.readFileSync(full, "utf8"), relativePath); }
  catch (error) { errors.push(`${relativePath}: cannot read file (${error.message})`); return { headers: [], records: [] }; }
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

// Review rows must point to the exact current bytes of the cited checked-in artifact.
const reviewPath = `${KIT}/public-source-review-2026-10-14.csv`;
const review = readCsv(reviewPath);
if (!review.headers.includes("signal_id") || !review.headers.includes("artifact_path") || !review.headers.includes("artifact_sha256")) {
  errors.push(`${reviewPath}: required provenance columns are missing`);
}
const signalIds = review.records.map(row => row.signal_id).filter(Boolean);
if (new Set(signalIds).size !== signalIds.length) errors.push(`${reviewPath}: duplicate signal_id`);
for (const row of review.records) {
  if (!row.signal_id) continue;
  if (!row.artifact_path || !row.artifact_sha256) {
    errors.push(`${reviewPath}: ${row.signal_id} lacks artifact path or SHA-256`);
    continue;
  }
  const full = path.resolve(ROOT, row.artifact_path);
  if (!full.startsWith(ROOT + path.sep)) {
    errors.push(`${reviewPath}: ${row.signal_id} artifact path escapes repository root`);
    continue;
  }
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    errors.push(`${reviewPath}: ${row.signal_id} artifact does not exist: ${row.artifact_path}`);
    continue;
  }
  if (!/^[a-f0-9]{64}$/i.test(row.artifact_sha256)) {
    errors.push(`${reviewPath}: ${row.signal_id} has invalid SHA-256 format`);
    continue;
  }
  const actual = sha256(full);
  if (actual !== row.artifact_sha256.toLowerCase()) {
    errors.push(`${reviewPath}: ${row.signal_id} hash mismatch for ${row.artifact_path}; recorded=${row.artifact_sha256}, actual=${actual}`);
  }
}
checks.push(`artifact hashes checked for ${review.records.filter(row => row.signal_id).length} signal rows`);

// Weekly review logs (weekly-signal-review-<week>.csv) follow the template columns exactly; every row cites one or
// more checked-in artifacts (";"-separated) whose current bytes match the recorded SHA-256 list, in order; signal ids
// are unique across the first review and all weekly logs; the review week is a real Monday-to-Sunday week (the convention of the first review).
const templateHeaders = readCsv(`${KIT}/weekly-signal-review.template.csv`).headers;
const weeklyFiles = fs.readdirSync(path.resolve(ROOT, KIT)).filter(f => /^weekly-signal-review-\d{4}-\d{2}-\d{2}\.csv$/.test(f)).sort();
const allSignalIds = new Set(signalIds);
for (const file of weeklyFiles) {
  const weeklyPath = `${KIT}/${file}`;
  const weekly = readCsv(weeklyPath);
  if (weekly.headers.join(",") !== templateHeaders.join(",")) errors.push(`${weeklyPath}: columns differ from weekly-signal-review.template.csv`);
  const weekStart = file.slice("weekly-signal-review-".length, -4);
  for (const [index, row] of weekly.records.entries()) {
    const where = `${weeklyPath}: row ${index + 2}`;
    if (row.review_week_start !== weekStart) errors.push(`${where} review_week_start ${row.review_week_start} differs from the file name week ${weekStart}`);
    const start = Date.parse(row.review_week_start + "T00:00:00Z"); const end = Date.parse(row.review_week_end + "T00:00:00Z");
    if (Number.isNaN(start) || Number.isNaN(end) || new Date(start).getUTCDay() !== 1 || end - start !== 6 * 86400000) errors.push(`${where} review week must run from a Monday to the following Sunday, as in the first review`);
    if (!row.signal_id) { errors.push(`${where} blank signal_id`); continue; }
    if (allSignalIds.has(row.signal_id)) errors.push(`${where} duplicate signal_id ${row.signal_id}`); else allSignalIds.add(row.signal_id);
    const paths = (row.artifact_path || "").split(";").map(x => x.trim()).filter(Boolean);
    const hashes = (row.artifact_sha256 || "").split(";").map(x => x.trim().toLowerCase()).filter(Boolean);
    if (!paths.length || paths.length !== hashes.length) { errors.push(`${where} ${row.signal_id}: artifact paths and SHA-256 values must pair up`); continue; }
    paths.forEach((rel, k) => {
      const full = path.resolve(ROOT, rel);
      if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { errors.push(`${where} ${row.signal_id}: artifact does not exist: ${rel}`); return; }
      if (!/^[a-f0-9]{64}$/.test(hashes[k])) { errors.push(`${where} ${row.signal_id}: invalid SHA-256 for ${rel}`); return; }
      if (sha256(full) !== hashes[k]) errors.push(`${where} ${row.signal_id}: hash mismatch for ${rel}`);
    });
    for (const col of ["observed_fact", "hypothesis", "alternative_explanations", "decision", "reviewer"]) if (!row[col]) errors.push(`${where} ${row.signal_id}: ${col} is empty`);
    if (!/^(true|false)$/.test(row.single_source_preliminary || "")) errors.push(`${where} ${row.signal_id}: single_source_preliminary must be true or false`);
  }
}
checks.push(`${weeklyFiles.length} weekly review log(s) checked against the template, artifact hashes and unique signal ids`);

// Structural and identity checks across all supporting capture registers.
const retailSnapshotFiles = fs.readdirSync(path.resolve(ROOT, KIT)).filter(f => /^public-retail-snapshot-\d{4}-\d{2}-\d{2}\.csv$/.test(f)).sort();
const supportingCsvs = [
  { file: "public-source-capture-2026-10-14.csv", id: "capture_id", required: ["source_url", "source_name", "observed_fact"] },
  // Every dated retail snapshot (the first one and each repeat capture) is checked the same way.
  ...retailSnapshotFiles.map(file => ({ file, id: "observation_id", required: ["source_url", "retailer", "observed_price_brl", "review_status", "observed_at_utc", "content_sha256"] })),
  { file: "public-source-provenance-2026-10-14.csv", id: "source_id", required: ["source_url", "access_method", "source_status"] },
  { file: "product-universe-initial-2026-10-14.csv", id: "product_id", required: ["brand", "product_name", "retailer", "inclusion_status"] },
  { file: "retail-sample-acceptance-2026-10-14.csv", id: "sample_id", required: ["access_basis_reference", "overall_row_decision", "notes"] },
];
for (const spec of supportingCsvs) {
  const file = `${KIT}/${spec.file}`;
  const csv = readCsv(file);
  for (const column of [spec.id, ...spec.required]) {
    if (!csv.headers.includes(column)) errors.push(`${file}: required column missing: ${column}`);
  }
  const ids = csv.records.map(row => row[spec.id]).filter(Boolean);
  if (ids.length !== csv.records.length) errors.push(`${file}: blank ${spec.id} value`);
  if (new Set(ids).size !== ids.length) errors.push(`${file}: duplicate ${spec.id}`);
  for (const [index, row] of csv.records.entries()) {
    if (row.source_url && !(row.source_url.startsWith("https://") || row.source_url.startsWith("http://"))) {
      errors.push(`${file}: row ${index + 2} has a non-HTTP source_url`);
    }
  }
  if (/^public-retail-snapshot-/.test(spec.file)) {
    const headers = readCsv(`${KIT}/public-retail-snapshot-2026-10-14.csv`).headers.join(",");
    if (csv.headers.join(",") !== headers) errors.push(`${file}: columns differ from the first retail snapshot`);
    for (const [index, row] of csv.records.entries()) {
      if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/.test(row.observed_at_utc || "")) errors.push(`${file}: row ${index + 2} observed_at_utc must be a UTC date or date-time`);
      // A listing the page shows as unavailable displays no price; the row records that fact with a blank price,
      // never an invented one. Every other row must carry the displayed price as a number.
      const unavailable = row.availability_status === "out_of_stock";
      if (!(unavailable && (row.observed_price_brl || "") === "") && !/^\d+(\.\d+)?$/.test(row.observed_price_brl || "")) errors.push(`${file}: row ${index + 2} observed_price_brl must be a number (blank only when availability_status is out_of_stock)`);
      if (row.review_status !== "preliminary" && row.review_status !== "accepted" && row.review_status !== "rejected") errors.push(`${file}: row ${index + 2} review_status must be preliminary, accepted or rejected`);
    }
  }
  if (spec.file === "product-universe-initial-2026-10-14.csv") {
    for (const [index, row] of csv.records.entries()) {
      if (row.inclusion_status !== "exploratory_only") errors.push(`${file}: row ${index + 2} must remain exploratory_only until QA`);
    }
  }
  if (spec.file === "retail-sample-acceptance-2026-10-14.csv") {
    for (const [index, row] of csv.records.entries()) {
      if (row.overall_row_decision !== "exploratory_only") errors.push(`${file}: row ${index + 2} must not pass baseline acceptance without completed QA`);
    }
  }
}
checks.push(`${supportingCsvs.length} supporting CSV registers (incl. ${retailSnapshotFiles.length} dated retail snapshot(s)) checked for structure, unique identities and exploratory-only status`);

// Uncaptured Trends slots must never masquerade as zero/empty search interest or a completed export.
const trendsPath = `${KIT}/${PILOT.trends.status_file}`;
const trends = readCsv(trendsPath);
const requiredIds = PILOT.trends.required_exports;
const trendById = new Map(trends.records.map(row => [row.export_id, row]));
for (const id of requiredIds) if (!trendById.has(id)) errors.push(`${trendsPath}: missing required export slot ${id}`);
const slotIds = trends.records.map(row => row.export_id);
if (new Set(slotIds).size !== slotIds.length) errors.push(`${trendsPath}: duplicate export_id`);
/* Every registered slot (the four version 1 slots and any later set registered under method v2) is validated the same way. */
for (const row of trends.records) {
  const id = row.export_id;
  if (!id) { errors.push(`${trendsPath}: blank export_id`); continue; }
  if (row.geo !== "BR" || row.search_type !== "Web Search" || row.query_type !== "Search term") {
    errors.push(`${trendsPath}: ${id} has unexpected geography/search configuration`);
  }
  if (row.category !== "All categories (cat=0)" || !row.source_url.includes("&cat=0&")) {
    errors.push(`${trendsPath}: ${id} must keep the pre-registered All categories (cat=0) setting`);
  }
  if (row.status === "not_captured") {
    if (row.exported_at_utc || row.raw_filename || row.raw_file_sha256) {
      errors.push(`${trendsPath}: ${id} is not_captured but contains export metadata`);
    }
    if (row.qa_status !== "not_started") errors.push(`${trendsPath}: ${id} is not_captured but QA is not not_started`);
  } else {
    if (!row.exported_at_utc || !row.raw_filename || !/^[a-f0-9]{64}$/i.test(row.raw_file_sha256 || "")) {
      errors.push(`${trendsPath}: ${id} is marked ${row.status} without timestamp, filename and SHA-256`);
    } else {
      const full = path.resolve(ROOT, KIT, row.raw_filename);
      if (!full.startsWith(path.resolve(ROOT, KIT) + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        errors.push(`${trendsPath}: ${id} raw export is not present inside the capture kit`);
      } else if (sha256(full) !== row.raw_file_sha256.toLowerCase()) {
        errors.push(`${trendsPath}: ${id} raw export SHA-256 does not match file bytes`);
      }
    }
  }
}
checks.push(`four registered Google Trends slots checked without fabricating missing exports`);

// Capture records must be traceable, dated, and linked to the same URLs cited by review rows. Each dated register
// (public-source-capture-<date>.csv) is immutable once cited by a review, so later captures go to a new dated file;
// every register is validated the same way and capture ids are unique across all of them.
const capturePath = `${KIT}/public-source-capture-2026-10-14.csv`;
const capture = readCsv(capturePath);
const captureFiles = fs.readdirSync(path.resolve(ROOT, KIT)).filter(f => /^public-source-capture-\d{4}-\d{2}-\d{2}\.csv$/.test(f)).sort();
const captureRequired = [
  "capture_id", "captured_on_utc", "source_published_on", "source_family",
  "source_name", "source_url", "universe_and_method", "observed_fact",
  "represents", "does_not_represent", "independence_group", "review_status",
];
const capturedUrls = new Set();
const allCaptureIds = new Set();
const captureRegisters = [];
for (const file of captureFiles) {
  const registerPath = `${KIT}/${file}`;
  const register = readCsv(registerPath);
  captureRegisters.push({ registerPath, register });
  if (register.headers.join(",") !== capture.headers.join(",")) errors.push(`${registerPath}: columns differ from the first dated register`);
  for (const column of captureRequired) {
    if (!register.headers.includes(column)) errors.push(`${registerPath}: required column missing: ${column}`);
  }
  const ids = register.records.map(row => row.capture_id).filter(Boolean);
  if (ids.length !== register.records.length) errors.push(`${registerPath}: blank capture_id`);
  for (const id of ids) { if (allCaptureIds.has(id)) errors.push(`${registerPath}: duplicate capture_id ${id}`); allCaptureIds.add(id); }
  const fileDate = file.slice("public-source-capture-".length, -4);
  for (const [index, row] of register.records.entries()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.captured_on_utc || "") || Number.isNaN(Date.parse(row.captured_on_utc))) {
      errors.push(`${registerPath}: row ${index + 2} has invalid captured_on_utc`);
    } else if (file !== "public-source-capture-2026-10-14.csv" && row.captured_on_utc !== fileDate) {
      errors.push(`${registerPath}: row ${index + 2} captured_on_utc ${row.captured_on_utc} differs from the register date ${fileDate}`);
    }
    if (!(row.source_url || "").startsWith("https://") && !(row.source_url || "").startsWith("http://")) errors.push(`${registerPath}: row ${index + 2} has invalid source_url`);
    if (!row.observed_fact.trim() || !row.represents.trim() || !row.does_not_represent.trim()) {
      errors.push(`${registerPath}: row ${index + 2} must separate observed fact, represents and does_not_represent`);
    }
    if (!row.independence_group.trim()) errors.push(`${registerPath}: row ${index + 2} lacks independence_group`);
    if (row.source_url) capturedUrls.add(row.source_url.trim());
  }
}
const provenancePath = `${KIT}/public-source-provenance-2026-10-14.csv`;
const provenance = readCsv(provenancePath);
const provenanceIds = provenance.records.map(row => row.source_id).filter(Boolean);
if (provenanceIds.length !== provenance.records.length) errors.push(`${provenancePath}: blank source_id`);
if (new Set(provenanceIds).size !== provenanceIds.length) errors.push(`${provenancePath}: duplicate source_id`);
const provenanceUrls = new Set(provenance.records.map(row => row.source_url).filter(Boolean).map(url => url.trim()));
for (const { registerPath, register } of captureRegisters) {
  for (const [index, row] of register.records.entries()) {
    if (row.source_url && !provenanceUrls.has(row.source_url.trim())) {
      errors.push(`${registerPath}: row ${index + 2} URL missing from source provenance register`);
    }
  }
}
for (const [index, row] of review.records.entries()) {
  const citedUrls = (row.source_url || "").split(";").map(url => url.trim()).filter(Boolean);
  if (!citedUrls.length || !citedUrls.some(url => capturedUrls.has(url))) {
    errors.push(`${reviewPath}: row ${index + 2} must cite at least one URL present in the dated capture register`);
  }
}
checks.push(`${captureFiles.length} dated capture register(s): dated rows, unique capture/provenance IDs across registers, source URL coverage and review-to-capture links checked`);

if (errors.length) {
  console.error(`${PILOT.label} capture-kit integrity FAILED:`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`${PILOT.label} capture-kit integrity passed:`);
for (const check of checks) console.log(`- ${check}`);
