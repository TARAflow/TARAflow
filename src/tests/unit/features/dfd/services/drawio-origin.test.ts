// Review 2026-12-12: messages counted as draw.io's when their origin only
// contained "diagrams.net" — https://diagrams.net.example.com and
// https://evildiagrams.net passed, and so did any other window. Now: exactly
// the embed origin and the editor's own iframe window.
import { describe, expect, it, vi } from "vitest";
import { DRAWIO_ORIGIN, isFromDrawio } from "features/dfd/services/drawio-origin";
import DrawioController from "features/dfd/services/drawio-controller";
import type CORSCommunicator from "features/dfd/services/cors-communicator";
import type LocalStorageModel from "features/dfd/services/local-storage-model";

const editorWindow = {} as Window;
const frame = { contentWindow: editorWindow } as HTMLIFrameElement;
const msg = (origin: string, source: unknown) => ({ origin, source }) as MessageEvent;

describe("isFromDrawio", () => {
  it("accepts the embed origin from the editor's iframe window", () => {
    expect(isFromDrawio(msg("https://embed.diagrams.net", editorWindow), frame)).toBe(true);
    expect(DRAWIO_ORIGIN).toBe("https://embed.diagrams.net");
  });

  it.each([
    "https://diagrams.net.example.com",
    "https://evildiagrams.net",
    "https://app.diagrams.net",
    "http://embed.diagrams.net",
    "https://embed.diagrams.net.example.com",
  ])("refuses the origin %s", (origin) => {
    expect(isFromDrawio(msg(origin, editorWindow), frame)).toBe(false);
  });

  it("refuses the right origin from another window, or without an iframe window", () => {
    expect(isFromDrawio(msg(DRAWIO_ORIGIN, {}), frame)).toBe(false);
    expect(isFromDrawio(msg(DRAWIO_ORIGIN, null), frame)).toBe(false);
    expect(isFromDrawio(msg(DRAWIO_ORIGIN, editorWindow), { contentWindow: null } as HTMLIFrameElement)).toBe(false);
    expect(isFromDrawio(msg(DRAWIO_ORIGIN, editorWindow), null)).toBe(false);
  });
});

describe("DrawioController ignores messages not from its draw.io frame", () => {
  function controller() {
    let deliver: (m: MessageEvent) => void = () => {};
    const send = vi.fn();
    const comm = {
      receive: (h: (m: MessageEvent) => void) => {
        deliver = h;
      },
      send,
      getTarget: () => frame,
    } as unknown as CORSCommunicator;
    new DrawioController(comm, { read: () => null, write: () => {} } as unknown as LocalStorageModel, "p");
    const configure = (origin: string, source: unknown) =>
      deliver({ origin, source, data: JSON.stringify({ event: "configure" }) } as MessageEvent);
    return { send, configure };
  }

  it("answers draw.io's configure event", () => {
    const { send, configure } = controller();
    configure(DRAWIO_ORIGIN, editorWindow);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ action: "configure" }));
  });

  it("does not answer a look-alike origin or another window", () => {
    const { send, configure } = controller();
    configure("https://evildiagrams.net", editorWindow);
    configure(DRAWIO_ORIGIN, {});
    expect(send).not.toHaveBeenCalled();
  });
});
