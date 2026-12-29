// electron/services/public-key-line.ts
// ==================== ONE OPENSSH PUBLIC KEY LINE ====================
// "Add signer → browse" (0.22 item 35b): the main process reads the picked
// file and hands the renderer one public key line — never other file content.
// A private key, an empty file or anything else yields null.

const KEY_TYPES = [
  "ssh-ed25519",
  "ssh-rsa",
  "ssh-dss",
  "ecdsa-sha2-nistp256",
  "ecdsa-sha2-nistp384",
  "ecdsa-sha2-nistp521",
  "sk-ssh-ed25519@openssh.com",
  "sk-ecdsa-sha2-nistp256@openssh.com",
];

/** Larger files are no public key file. */
export const PUBLIC_KEY_FILE_LIMIT = 16 * 1024;

/**
 * The first line of `text` that is an OpenSSH public key (`<type> <base64>
 * [comment]`), trimmed; null when there is none or the text holds a private
 * key. The comment is kept (it names the key) but limited to printable text.
 */
export function publicKeyLine(text: string): string | null {
  if (/PRIVATE KEY/.test(text)) return null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^(\S+) ([A-Za-z0-9+/]+={0,3})(?: ([\x20-\x7e]*))?$/.exec(line);
    if (!m || !KEY_TYPES.includes(m[1])) continue;
    return m[3] ? `${m[1]} ${m[2]} ${m[3].trim()}`.trim() : `${m[1]} ${m[2]}`;
  }
  return null;
}
