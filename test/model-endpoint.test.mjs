import assert from "node:assert/strict";
import test from "node:test";
import { shouldShowForModel } from "../extensions/pi-ram-footer.ts";

test("keeps support for the built-in llama.cpp provider", () => {
	assert.equal(shouldShowForModel({ provider: "llama.cpp", baseUrl: "" }), true);
});

test("shows for HTTP(S) loopback endpoints regardless of provider name", () => {
	for (const [provider, baseUrl] of [
		["ollama", "http://localhost:11434/v1"],
		["lm-studio", "http://127.0.0.1:1234/v1"],
		["custom", "http://[::1]:8000/v1"],
		["local-https", "https://LOCALHOST.:8080/v1"],
	]) {
		assert.equal(shouldShowForModel({ provider, baseUrl }), true, baseUrl);
	}
});

test("does not show for non-loopback, non-HTTP, or missing endpoints", () => {
	for (const baseUrl of [
		"https://api.example.com/v1",
		"http://localhost.example.com/v1",
		"http://localhost@api.example.com/v1",
		"http://192.168.1.2:8000/v1",
		"ftp://localhost/v1",
		"not-a-url",
		"",
	]) {
		assert.equal(shouldShowForModel({ provider: "custom", baseUrl }), false, baseUrl);
	}
	assert.equal(shouldShowForModel(undefined), false);
});
