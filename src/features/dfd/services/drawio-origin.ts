// features/dfd/services/drawio-origin.ts
//
// The DFD editor embeds draw.io from this origin. A message counts as
// draw.io's only when it comes from exactly this origin and from the editor's
// own iframe window. Before, any origin containing "diagrams.net" passed
// (https://diagrams.net.example.com, https://evildiagrams.net) — and every
// other window of that origin too.

export const DRAWIO_ORIGIN = "https://embed.diagrams.net";

/** True when the message comes from the draw.io editor in this iframe. */
export function isFromDrawio(
  message: Pick<MessageEvent, "origin" | "source">,
  frame: HTMLIFrameElement | null | undefined,
): boolean {
  const window = frame?.contentWindow;
  return message.origin === DRAWIO_ORIGIN && !!window && message.source === window;
}
