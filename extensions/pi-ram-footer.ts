import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { readFile } from "node:fs/promises";
import { totalmem } from "node:os";

const STATUS = "pi-ram-footer";
const REFRESH_MS = 5_000;
const BAR_WIDTH = 10;

type ModelEndpoint = Pick<NonNullable<ExtensionContext["model"]>, "provider" | "baseUrl">;

export function shouldShowForModel(model: ModelEndpoint | undefined): boolean {
	if (!model) return false;
	if (model.provider === "llama.cpp") return true;

	try {
		const { protocol, hostname } = new URL(model.baseUrl);
		return (protocol === "http:" || protocol === "https:") &&
			["localhost", "localhost.", "127.0.0.1", "[::1]"].includes(hostname);
	} catch {
		return false;
	}
}

function getMacUsedPercent(output: string, totalBytes: number): number | undefined {
	const pageSize = Number(output.match(/page size of (\d+) bytes/)?.[1]);
	const pages = new Map(
		Array.from(output.matchAll(/^([^:\r\n]+):[ \t]+(\d+)\.?[ \t]*$/gm), ([, label, count]) => [label, Number(count)] as const),
	);
	const anonymous = pages.get("Anonymous pages");
	const purgeable = pages.get("Pages purgeable");
	const wired = pages.get("Pages wired down");
	const compressed = pages.get("Pages occupied by compressor");
	if (!(pageSize > 0) || !(totalBytes > 0) || anonymous === undefined || purgeable === undefined || wired === undefined || compressed === undefined) {
		return undefined;
	}

	// Approximate app + wired + compressed memory, excluding file cache and swap.
	const usedPages = Math.max(0, anonymous - purgeable) + wired + compressed;
	return Math.min(100, Math.round((usedPages * pageSize * 100) / totalBytes));
}

export function getLinuxUsedPercent(meminfo: string): number | undefined {
	const total = Number(meminfo.match(/^MemTotal:[ \t]+(\d+)[ \t]+kB[ \t]*$/m)?.[1]);
	const available = Number(meminfo.match(/^MemAvailable:[ \t]+(\d+)[ \t]+kB[ \t]*$/m)?.[1]);
	if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(available) || available > total) return undefined;
	return Math.round(((total - available) * 100) / total);
}

export default function piRamFooter(pi: ExtensionAPI) {
	const platform = process.platform;
	if (platform !== "darwin" && platform !== "linux") return;

	let stop: (() => void) | undefined;

	function update(ctx: ExtensionContext, model: ModelEndpoint | undefined) {
		stop?.();
		stop = undefined;
		if (ctx.mode !== "tui" || !shouldShowForModel(model)) return;

		const controller = new AbortController();
		let sampling = false;
		let lastStatus: string | undefined;
		const totalBytes = platform === "darwin" ? totalmem() : 0;

		async function sample(): Promise<number | undefined> {
			try {
				if (platform === "linux") {
					const meminfo = await readFile("/proc/meminfo", { encoding: "utf8", signal: controller.signal });
					return getLinuxUsedPercent(meminfo);
				}
				const result = await pi.exec("/usr/bin/vm_stat", [], {
					signal: controller.signal,
					timeout: 1500,
					maxBuffer: 16_384,
				});
				if (result.code === 0 && !result.truncated) return getMacUsedPercent(result.stdout, totalBytes);
			} catch {
				// A failed sample is displayed as unavailable until the next tick.
			}
			return undefined;
		}

		const refresh = async () => {
			if (controller.signal.aborted || sampling) return;
			sampling = true;
			try {
				const percent = await sample();
				if (controller.signal.aborted) return;
				const filled = percent === undefined ? 0 : Math.round((percent / 100) * BAR_WIDTH);
				const text = percent === undefined ? "RAM unavailable" : `RAM ${percent}% used ${"▰".repeat(filled)}${"▱".repeat(BAR_WIDTH - filled)}`;
				const status = ctx.ui.theme.fg("dim", text);
				if (status !== lastStatus) {
					ctx.ui.setStatus(STATUS, status);
					lastStatus = status;
				}
			} catch {
				// If the footer update fails, retry on the next tick.
			} finally {
				sampling = false;
			}
		};

		const timer = setInterval(() => void refresh(), REFRESH_MS);
		timer.unref();
		stop = () => {
			clearInterval(timer);
			controller.abort();
			ctx.ui.setStatus(STATUS, undefined);
		};
		void refresh();
	}

	pi.on("session_start", (_event, ctx) => update(ctx, ctx.model));
	pi.on("model_select", (event, ctx) => update(ctx, event.model));
	pi.on("session_shutdown", () => {
		stop?.();
		stop = undefined;
	});
}
