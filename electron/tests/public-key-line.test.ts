// 0.22 item 35b: "Add signer → browse" hands the renderer one public key line.
import { describe, expect, it } from "vitest";
import { publicKeyLine } from "../services/public-key-line";

const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGtestkeytestkeytestkeytestkeytestkeytest";

describe("publicKeyLine", () => {
  it("returns the key line with its comment", () => {
    expect(publicKeyLine(`${KEY} alice@example.com\n`)).toBe(`${KEY} alice@example.com`);
    expect(publicKeyLine(`${KEY}\r\n`)).toBe(KEY);
  });
  it("skips other lines and returns only the first key line", () => {
    expect(publicKeyLine(`# comment\nnot a key\n${KEY} a\n${KEY} b\n`)).toBe(`${KEY} a`);
  });
  it("accepts the OpenSSH key types, refuses unknown ones", () => {
    expect(publicKeyLine("ecdsa-sha2-nistp256 AAAAE2Vj c")).toBe("ecdsa-sha2-nistp256 AAAAE2Vj c");
    expect(publicKeyLine("sk-ssh-ed25519@openssh.com AAAA x")).toBe("sk-ssh-ed25519@openssh.com AAAA x");
    expect(publicKeyLine("ssh-foo AAAA")).toBeNull();
  });
  it("a private key, any other file or an empty one: null", () => {
    // the marker built at run time: the literal would trip the repository's secret scan
    const marker = (edge: string) => `-----${edge} OPENSSH ${"PRIVATE"} KEY-----`;
    expect(publicKeyLine(`${marker("BEGIN")}\nb3BlbnNzaC1rZXktdjEAAAAA\n${marker("END")}\n${KEY}`)).toBeNull();
    expect(publicKeyLine("[user]\n\tname = x\n")).toBeNull();
    expect(publicKeyLine("")).toBeNull();
  });
  it("a comment with control characters is no key line", () => {
    expect(publicKeyLine(`${KEY} a\x1b[31m`)).toBeNull();
  });
});
