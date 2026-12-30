# Updates, keys and credentials in the threats and the matrix (0.22 items 6 – 8)

**Status:** v0.1 · 2026-12-30 · design for 0.22 items 6 (M, model coverage stage 2:
`updateEncryption`, `keyRenewal`), 7 (M, F-7 certificate management) and 8 (L, EMB-2b update /
credential templates). One design because the three items read the same properties and their
threats compete for the same slots (checklist: "items 6 – 8 together"). Decisions D1 – D6 (§7)
are open; item 6 is specified to build, items 7 and 8 to the level their decisions need.

## 1. Problem

Since 0.18 (FX-19, patch 68) the model knows how an update package is protected
(`updateEncryption`: none / per type / per device) and how keys and certificates are renewed
(`keyRenewal`: not possible / in an encrypted update / over a secure channel / on site / in
plain). They feed three DFD warnings (`endpoint-protection-validator.ts`: renewal in plain, over
a channel the element does not offer, in an update that is not encrypted) — nothing else. A
model that says "keys travel in plain" gets no threat, no measure and no row in the IEC 62443
matrix. EMB-2b (EMB3D TID-210, -215, -217, -311, -312, -314, -328) asks for threats from the
update and credential properties that feed no template today (`defaultCredentials`,
`loginLockout`, `passwordStrength`, `authenticatorChangeable`, `updateEncryption`,
`updateDelivery`; `updateMechanism` only feeds the unsigned-update gap T-004).

## 2. Facts (checked 2026-12-30)

- **Fields.** `updateEncryption` on Process and Multiprocess, shown when the element is updated
  (`MODEL_CONDITIONS.updatable`: `updateMechanism` set and not `none`); `keyRenewal` on Process
  and Multiprocess, shown where the element holds keys (`usesKeys`: it terminates a TLS channel or
  authenticates by certificate / mTLS). Both conditions read the element alone — no neighbours.
- **The examples set neither field** (and no `certificateManagement`). Whatever the generator
  does with a **set** value leaves their threats unchanged; only a rule for the unset value would
  change them (D2).
- **The matcher.** One threat per element and STRIDE category (the slot); `contextMatch` reads
  raw properties for the keys in `MATCHED_CONTEXT_KEYS`; the most specific template wins, a fact
  before an assumption (FX-7: a weak control left unset is assumed weak), ties in catalogue order;
  the winner proposes the measures of more general templates it displaces (0.21 patch 31) and a
  `safetyFunction` template the measures of those it ties with (patches 43, 44) — no other tie is
  merged ("several threats per slot" is after 1.0).
- **The slots the new threats would take** (Process / Multiprocess): I — the gap template I-001
  (`authenticatorStorage` software only: keys extractable) and the general I templates; T — gap
  T-004 (Multiprocess, `updateMechanism` none / manual local: unsigned update); S — gap S-001
  (`accountManagement` local only); D — gap D-001 (Multiprocess, no backup).
- **R-3 / R-4** (model-coverage plan): a registered field is read through its predicate
  (`readModelField`) — a hidden field says nothing. The matcher reads `updateMechanism` raw
  today (registered before R-3, the source guard allows the catalogue service); the two stage-2
  fields must not be read raw: a `keyRenewal: plaintext` left on an element that no longer
  holds keys would raise a threat for a field the analyst cannot see.
- **R-2** (stage 2): `not_specified` keeps today's output.
- **No measure** in the catalogue encrypts update packages or renews keys.
- **Standards** (paraphrased): EN 18031-1 SUM-2 asks only for integrity and authenticity of an
  update; its guidance points to confidential communication (SCM-3) when an update carries
  confidential cryptographic keys. EN IEC 62443-4-2/prAA CR 3.10 and RE(1): updatable,
  authenticity and integrity — no confidentiality. CR 1.8 (SL-C 2 – 4) applies where the
  component takes part in a PKI; its recommended artefacts include key management and the
  certificate lifecycle. CR 4.1 is the confidentiality of information in transit and at rest.

## 3. Item 6 — `updateEncryption` and `keyRenewal` (stage 2)

### 3.1 Threats

Two gap templates, both **I** on Process and Multiprocess (the consequence is disclosure — of
the firmware and what it carries, of the keys), in `shared/threats-gap.json`:

| Template | Matches | Threat (sense) | Measures |
|---|---|---|---|
| gap I-002 (EMB3D TID-215) | `updateEncryption: none`, read where shown | Update packages are readable in transit and at rest: firmware, embedded secrets and IP are exposed, and the image can be analysed for the next attack | new M-I-UPD-001 (encrypt update packages; per device where they carry device secrets), M-T-007 (signed updates — encryption does not replace it) |
| gap I-003 | renewal exposes the keys: `keyRenewal: plaintext`, **or** `encrypted_update` while the update is not encrypted (`none`) or the element is not updated (D3) | New keys or certificates travel in plain: whoever reads the renewal impersonates the element | new M-I-KEY-001 (renew keys only over an authenticated, encrypted channel or inside an encrypted update; keys unique per device), M-I-006 (keys in protected storage) |

- **Unset = no threat** (R-2, D2): the keys match only an explicit value, as `systemClass`
  does, not the FX-7 "weak when unset" of `weak()`. The DFD warnings stay the prompt to set them.
- **Read through the predicate**: the matcher gets the two values from `readModelField` with a
  visibility context built from the element (both conditions are element-local), so a hidden
  value never matches. The derived case of I-003 is a context key of its own
  (`keyRenewalExposed: true`, computed from both fields in the same place), not a second
  template — one threat per cause.
- **Mitigation effects** (D-29, `implemented-controls-mapper.ts`): `updateEncryption` per type /
  per device marks M-I-UPD-001 implemented; `keyRenewal` secure channel, on site, or encrypted
  update with an encrypted update marks M-I-KEY-001 implemented. The threats do not fire then
  anyway; the marks matter where a measure is proposed by another template (the slot rule of
  D1).
- **The slot**: an element with software-only key storage (I-001) **and** an unencrypted update
  (I-002) has two gap facts in the I slot. Today one of them wins in catalogue order and the
  other is lost (D1).

### 3.2 Matrix

- **CR 1.8** (type C today, targets the public-key users): becomes **B** — the checklist
  "certificate policy and best practice followed", "key and certificate lifecycle: renewal and
  revocation"; the second item is answered *yes* by `keyRenewal` secure channel / on site /
  encrypted update with an encrypted update (the same rule as M-I-KEY-001). Plaintext and not
  possible leave it open (the DFD warning names why). Item 7 adds `certificateManagement` to the
  same row (§4).
- **CR 3.10 RE(1)** unchanged — encryption is not authenticity or integrity; a signed but
  unencrypted update meets it (prAA, EN 18031 SUM-2).
- **CR 4.1** unchanged for now — the matrix rows are about flows and stores; an update is
  neither in the model. The I-002 / I-003 risks carry the confidentiality of the update and the
  keys. EN 18031 SCM-3 / SUM-2 come with the EN 18031 module (roadmap §3.3), which reads the
  same two fields.

### 3.3 Result change (rule 1, release note)

New threats and measures only where an element **sets** `updateEncryption: none` or a renewal
that exposes the keys — none of the examples does, so their threats and risks stay as they are.
The matrix row CR 1.8 changes from C to B in every project with public-key use: 10 example files
use certificate or mTLS authentication; the results dump compares the matrix too
(`dumpCompliance`), so its CR 1.8 rows change — the expected difference of step 3, checked
against `results-dump/0.21`.

## 4. Item 7 — F-7 `certificateManagement` (CR 1.8)

From the coverage document (§818): Process / Multiprocess, shown where certificates are used
(the `usesKeys` condition restricted to certificates), values self-signed · own CA · PKI with
revocation. CR 1.8 B: satisfied by own CA or PKI with revocation; self-signed leaves the
checklist item "certificate policy" open. Threat effect (stage 2, needs a decision — D5): a
self-signed certificate on a channel the element terminates is an **S** gap (no revocation —
a stolen key stays valid until the certificate expires) on the Process / Multiprocess S slot,
where gap S-001 and the general S templates are. Built after item 6, as the roadmap says.

## 5. Item 8 — EMB-2b templates (outline)

| TID | Property | Slot | Note |
|---|---|---|---|
| 210 unpatchable device | `updateMechanism: none` | T (Multiprocess, Process) | T-004 holds `none` today with the text of an unsigned update; EMB3D design §4.5: own template, so "no fix possible" and "forged fix" stay apart — T-004 keeps `manual_local` (D6) |
| 215 unencrypted update | `updateEncryption: none` | I | = gap I-002 of item 6 |
| 217 update-induced DoS | `updateMechanism` + `updateDelivery: automatic` | D | an update that bricks or stops the device mid-operation; competes with gap D-001 |
| 311 default credentials | `defaultCredentials` | S | competes with gap S-001 |
| 312 credential change abuse | `authenticatorChangeable` | E or S | changing credentials without the old one |
| 314 brute force | `loginLockout`, `passwordStrength` | S | the interface lockout already modulates brute force (CM-5a) |
| 328 hard-coded credentials | `defaultCredentials` value for fixed credentials | S | 311 and 328 likely one template with two values |

The S slot gets up to four gap facts (S-001, 311/328, 312, 314); that makes D1 decisive for
item 8 more than for item 6. Each template: measures, mitigation effects, R-2 (unset = no
threat unless decided otherwise), the displacement guard (`template-displacement.ts`), the
catalogue guards (`catalog-unreachable-templates.test.ts`), text in en + de.

## 6. Steps

| Step | Content | Item | State |
|---|---|---|---|
| 1 | This design | 6 – 8 | patch 37 |
| 2 | Context keys through the predicate (`updateEncryption`, `keyRenewalExposed`), gap I-002 / I-003, M-I-UPD-001 / M-I-KEY-001, mitigation effects, the slot rule of D1, tests (R-2 per field, hidden field, slot) | 6 | |
| 3 | CR 1.8 as B with the `keyRenewal` answer; field register (`keyRenewal`, `updateEncryption` → threats + compliance); release note; tick item 6 | 6 | |
| 4 | F-7 field, CR 1.8 evidence, threat effect per D5 | 7 | |
| 5 | EMB-2b templates in two patches (update: 210, 217; credentials: 311/328, 312, 314) | 8 | |

## 7. Decisions

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | Two gap facts in one slot (I-001 + I-002, later up to four in S) | (a) as today — catalogue order, the other threat is lost · (b) the winner proposes the measures of the gap templates it ties with on facts (the safety rule of patch 44 widened to gap templates) — one threat, every measure · (c) every gap template that matches on a fact yields a threat of its own beside the slot winner — "several threats per slot" for gap facts, brought forward from after 1.0 | **(b)** for 0.22: no lost measure, no change of the slot model; the threat names one cause, the others are visible as measures. (c) is the right end state but changes identity and displacement across the catalogue — after 1.0 as planned |
| D2 | Unset value | (a) no threat (R-2) · (b) weak when unset (FX-7) | **(a)** — R-2 is the stage-2 rule; an unencrypted update is not a weakness by itself where the package carries nothing secret; the DFD warnings ask for the value |
| D3 | Renewal "in an encrypted update" while the update is not encrypted (or the element is not updated) | (a) the same threat as plaintext (derived key) · (b) DFD warning only | **(a)** — the keys travel in plain either way; the warning already says so, the threat makes it a risk |
| D4 | CR 1.8 now | (a) B with the `keyRenewal` answer in item 6 · (b) wait for F-7 | **(a)** — the row says "statement only" today although the model answers half of it |
| D5 | F-7 threat effect | (a) S gap for self-signed certificates · (b) matrix only | **(a)** if D1 = b (the S slot carries the measures); else (b) |
| D6 | TID-210 vs. T-004 | (a) own template for `none`, T-004 keeps `manual_local` · (b) T-004 extended | **(a)** — EMB3D design §4.5: two goals (availability of a fix vs. integrity of the update) |
