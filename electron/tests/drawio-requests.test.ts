import { describe, expect, it } from "vitest";
import { blockDiagnostics, isDrawioFrameUrl, withoutReferrer } from "../drawio-requests";

describe("withoutReferrer", () => {
  it("drops Referer and Origin in any case, keeps the rest", () => {
    expect(
      withoutReferrer({
        Referer: "http://localhost:5173/",
        origin: "http://localhost:5173",
        "User-Agent": "ua",
        Accept: "text/html",
      }),
    ).toEqual({ "User-Agent": "ua", Accept: "text/html" });
  });
});

describe("blockDiagnostics", () => {
  it("keeps only the headers that explain a block", () => {
    expect(
      blockDiagnostics({
        Server: ["cloudflare"],
        "CF-Ray": ["a495307a4aa0b86b-ZRH"],
        "Set-Cookie": ["x=1"],
      }),
    ).toEqual({ server: "cloudflare", "cf-ray": "a495307a4aa0b86b-ZRH" });
  });
});

describe("isDrawioFrameUrl (review 2026-12-12)", () => {
  it("matches the draw.io editor frame only by its exact origin", () => {
    expect(isDrawioFrameUrl("https://embed.diagrams.net/?embed=1&proto=json")).toBe(true);
    expect(isDrawioFrameUrl("https://diagrams.net.example.com/")).toBe(false);
    expect(isDrawioFrameUrl("https://evildiagrams.net/")).toBe(false);
    expect(isDrawioFrameUrl("https://example.com/?next=https://embed.diagrams.net")).toBe(false);
    expect(isDrawioFrameUrl("http://embed.diagrams.net/")).toBe(false);
    expect(isDrawioFrameUrl("about:blank")).toBe(false);
    expect(isDrawioFrameUrl("")).toBe(false);
  });
});
