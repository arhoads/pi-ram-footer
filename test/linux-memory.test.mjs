import assert from "node:assert/strict";
import test from "node:test";
import { getLinuxUsedPercent } from "../extensions/pi-ram-footer.ts";

test("uses MemAvailable rather than MemFree or swap", () => {
	const meminfo = "MemTotal:       8000 kB\nMemFree:         300 kB\nMemAvailable:   3600 kB\nSwapTotal:      4000 kB\n";
	assert.equal(getLinuxUsedPercent(meminfo), 55);
});

test("rounds the percentage and handles zero and full usage", () => {
	assert.equal(getLinuxUsedPercent("MemTotal: 900 kB\nMemAvailable: 100 kB\n"), 89);
	assert.equal(getLinuxUsedPercent("MemTotal: 900 kB\nMemAvailable: 900 kB\n"), 0);
	assert.equal(getLinuxUsedPercent("MemTotal: 900 kB\nMemAvailable: 0 kB\n"), 100);
});

test("rejects missing, malformed, and inconsistent readings", () => {
	assert.equal(getLinuxUsedPercent("MemTotal: 8000 kB\nMemFree: 300 kB\n"), undefined);
	assert.equal(getLinuxUsedPercent("MemTotal: 8000 kB\nMemAvailable: unknown\n"), undefined);
	assert.equal(getLinuxUsedPercent("MemTotal: 8000 kB\nMemAvailable: 9000 kB\n"), undefined);
	assert.equal(getLinuxUsedPercent("MemTotal: 0 kB\nMemAvailable: 0 kB\n"), undefined);
});
