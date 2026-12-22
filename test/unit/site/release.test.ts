import { expect, test } from "bun:test";
import { readRelease } from "../../../site/lib/release.ts";

const answer =
  (status: number, body: unknown): (() => Promise<Response>) =>
  () =>
    Promise.resolve(Response.json(body, { status }));
const assets = ["install.ps1", "install.sh", "uninstall.ps1", "uninstall.sh"].map((name) => ({ name }));

test("a published release gives its version", async () => {
  expect(await readRelease(answer(200, { tag_name: "v0.3.1", assets }))).toBe("0.3.1");
});

test("no release yet is an answer, not an error", async () => {
  expect(await readRelease(answer(404, { message: "Not Found" }))).toBeNull();
});

test("any other answer stops the build, so the page that is live stays", () => {
  expect(readRelease(answer(403, { message: "rate limit" }))).rejects.toThrow("403");
  expect(readRelease(answer(500, {}))).rejects.toThrow("500");
});

test("a release without the install scripts stops the build, because the lines would not work", () => {
  expect(readRelease(answer(200, { tag_name: "v0.3.1", assets: assets.slice(1) }))).rejects.toThrow(
    "install.ps1",
  );
});
