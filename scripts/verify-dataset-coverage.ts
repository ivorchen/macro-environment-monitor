import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { scoreFromSnapshotInputs } from "../lib/time-machine/scorer-adapter";
import {
  EXPECTED_SCORING_INPUT_IDS,
  TIME_MACHINE_INPUT_KEYS,
  type TimeMachineDataset,
} from "../lib/time-machine/types";

const DATASET_PATH = path.resolve(process.cwd(), "data/history-v2-alpha.json");

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Coverage verification failed: ${message}`);
  }
}

function checkNoNonFinite(value: unknown, pathLabel: string) {
  if (typeof value === "number") {
    assert(Number.isFinite(value), `Non-finite number at ${pathLabel}: ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      checkNoNonFinite(value[i], `${pathLabel}[${i}]`);
    }
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      checkNoNonFinite(nested, `${pathLabel}.${key}`);
    }
  }
}

async function main() {
  const raw = await readFile(DATASET_PATH, "utf8");
  const dataset = JSON.parse(raw) as TimeMachineDataset;
  const gzBytes = gzipSync(Buffer.from(raw, "utf8"), { level: 9 }).byteLength;

  assert(dataset.version === "history-v2-alpha", `Unexpected dataset version: ${dataset.version}`);
  assert(
    dataset.methodologyVersion === "macro-risk-v2-alpha",
    `Unexpected methodologyVersion: ${dataset.methodologyVersion}`,
  );
  assert(dataset.snapshots.length >= 1300, `Expected >= 1300 weeks, got ${dataset.snapshots.length}`);
  assert(dataset.startDate.startsWith("2000-01-"), `Expected start in Jan 2000, got ${dataset.startDate}`);

  checkNoNonFinite(dataset, "dataset");

  let prevDate = "";
  let parityMaxDiff = 0;

  for (const snap of dataset.snapshots) {
    assert(
      /^\d{4}-\d{2}-\d{2}$/.test(snap.weekEndDate),
      `Invalid weekEndDate format: ${snap.weekEndDate}`,
    );
    const day = new Date(`${snap.weekEndDate}T00:00:00Z`).getUTCDay();
    assert(day === 5, `Snapshot date ${snap.weekEndDate} is not a Friday (day=${day})`);
    assert(
      prevDate === "" || snap.weekEndDate > prevDate,
      `Dates not strictly monotonic: ${prevDate} -> ${snap.weekEndDate}`,
    );
    prevDate = snap.weekEndDate;

    // Verify no silent zero-imputation before true historical inception dates
    if (snap.weekEndDate < "2003-01-02") {
      assert(
        snap.inputs["rates-real-10y"].value === null,
        `DFII10 must be null before 2003-01-02 (got ${snap.inputs["rates-real-10y"].value} on ${snap.weekEndDate})`,
      );
    }
    if (snap.weekEndDate < "2003-05-01") {
      assert(
        snap.inputs["breadth-equal-weight"].value === null,
        `RSP/SPY must be null before 2003-05-01 (got ${snap.inputs["breadth-equal-weight"].value} on ${snap.weekEndDate})`,
      );
    }
    if (snap.weekEndDate < "2006-07-01") {
      assert(
        snap.inputs["credit-regional-banks"].value === null,
        `KRE/SPY must be null before 2006-07-01 (got ${snap.inputs["credit-regional-banks"].value} on ${snap.weekEndDate})`,
      );
    }

    // Verify exact scoring parity with macro-risk-v2-alpha
    const recomputed = scoreFromSnapshotInputs(snap.inputs, dataset.generatedAt);
    assert(
      recomputed.composite === snap.score.composite && recomputed.zone === snap.score.zone,
      `Parity mismatch at ${snap.weekEndDate}: stored=${snap.score.composite}/${snap.score.zone}, recomputed=${recomputed.composite}/${recomputed.zone}`,
    );
    if (recomputed.exactComposite !== null && snap.score.exactComposite !== null) {
      const diff = Math.abs(recomputed.exactComposite - snap.score.exactComposite);
      if (diff > parityMaxDiff) parityMaxDiff = diff;
    }
    assert(
      snap.score.availableInputs + snap.score.missingKeys.length === EXPECTED_SCORING_INPUT_IDS.length,
      `Coverage accounting mismatch at ${snap.weekEndDate}`,
    );
  }
  assert(parityMaxDiff <= 0.001, `Exact score parity drift too large: ${parityMaxDiff}`);

  // Decade coverage summary
  const decades = ["2000s", "2010s", "2020s"] as const;
  console.log(`\n=== Macro Time Machine Coverage Report ===`);
  console.log(`Weeks: ${dataset.snapshots.length} (${dataset.startDate} -> ${dataset.endDate})`);
  console.log(`JSON: ${(Buffer.byteLength(raw, "utf8") / 1024).toFixed(1)} KB | Gzip: ${(gzBytes / 1024).toFixed(1)} KB`);
  console.log(`Max exact parity diff: ${parityMaxDiff.toFixed(6)}\n`);

  for (const decade of decades) {
    const startYr = Number(decade.slice(0, 4));
    const slice = dataset.snapshots.filter((s) => {
      const yr = Number(s.weekEndDate.slice(0, 4));
      return yr >= startYr && yr < startYr + 10;
    });
    const avgCov =
      slice.reduce((sum, s) => sum + s.score.availableInputs, 0) / Math.max(1, slice.length);
    const minCov = Math.min(...slice.map((s) => s.score.availableInputs));
    const maxCov = Math.max(...slice.map((s) => s.score.availableInputs));
    console.log(
      `${decade} (${slice.length} wks): avg ${avgCov.toFixed(1)}/16 inputs (range ${minCov}–${maxCov})`,
    );
  }

  console.log(`\nPer-input non-null coverage across all ${dataset.snapshots.length} weeks:`);
  for (const key of TIME_MACHINE_INPUT_KEYS) {
    const count = dataset.snapshots.filter((s) => s.inputs[key].value !== null).length;
    const pct = ((count / dataset.snapshots.length) * 100).toFixed(1);
    const firstDate = dataset.snapshots.find((s) => s.inputs[key].value !== null)?.weekEndDate ?? "none";
    console.log(`  ${key.padEnd(35)} ${String(count).padStart(4)} (${pct.padStart(5)}%) | first=${firstDate}`);
  }
  console.log(`\nVerification PASSED.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
