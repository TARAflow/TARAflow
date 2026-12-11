// @vitest-environment jsdom
//
// 0.21 item 38 (manual test 0.19): the signing key of the repository's git
// config is shown in its field — also when the project's format differs from
// git's — and the field says where it comes from.
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditConfigDialog } from "features/audit/components/audit-config-dialog";
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => String((o?.defaultValue as string | undefined) ?? k), i18n: { language: "en" } }),
}));
afterEach(cleanup);

const gitWith = (values: Record<string, string>) => ({
  raw: vi.fn(async (args: string[]) => {
    const key = args.join(" ");
    const hit = Object.entries(values).find(([q]) => key === `config ${q}`);
    return hit ? { success: true, data: hit[1] } : { success: false, error: "not set" };
  }),
});

function open(signing: AuditConfig["signing"], git: Record<string, string>, signingRequired = false) {
  render(
    <AuditConfigDialog
      open
      config={{ ...DEFAULT_AUDIT_CONFIG, signing } as AuditConfig}
      onSave={vi.fn()}
      onClose={vi.fn()}
      gitService={gitWith(git) as never}
      signingRequired={signingRequired}
    />,
  );
  fireEvent.click(screen.getByRole("tab", { name: /Signing/i }));
}
const HINT = /From the repository's git config \(user\.signingkey\)/;

describe("signing key from the git config in its field", () => {
  it("the project says GPG, git signs with SSH: the SSH path shown, with the hint", async () => {
    open({ enabled: true, format: "gpg" }, { "user.signingkey": "/keys/.ssh/sign.pub", "gpg.format": "ssh" });
    const field = (await screen.findByTestId("ssh-signing-key-path")) as HTMLInputElement;
    expect(field.value).toBe("/keys/.ssh/sign.pub");
    expect(screen.getByTestId("signing-key-from-git").textContent).toMatch(HINT);
  });

  it("signing required, the project on SSH, git on OpenPGP: the GPG key id shown", async () => {
    open({ enabled: true, format: "ssh" }, { "user.signingkey": "ABCD1234", "gpg.format": "openpgp" }, true);
    const field = (await screen.findByTestId("gpg-signing-key-id")) as HTMLInputElement;
    expect(field.value).toBe("ABCD1234");
    expect(screen.getByText(HINT)).toBeTruthy();
  });

  it("the user's own key: kept, no hint; typing another value drops the hint", async () => {
    open({ enabled: true, format: "ssh", sshSigningKeyPath: "/mine.pub" }, { "user.signingkey": "/theirs.pub", "gpg.format": "ssh" });
    const field = screen.getByTestId("ssh-signing-key-path") as HTMLInputElement;
    await new Promise((r) => setTimeout(r, 20));
    expect(field.value).toBe("/mine.pub");
    expect(screen.queryByText(HINT)).toBeNull();
    fireEvent.change(field, { target: { value: "/theirs.pub" } });
    await waitFor(() => expect(screen.getByText(HINT)).toBeTruthy());
    fireEvent.change(field, { target: { value: "/other.pub" } });
    expect(screen.queryByText(HINT)).toBeNull();
  });
});
