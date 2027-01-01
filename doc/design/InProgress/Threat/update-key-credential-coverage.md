# Updates, keys and credentials in the threats and the matrix (0.22 items 6 – 8)

**Status:** v0.2 · 2027-01-01 · D9 decided (user, with the review of 2a86083a: 311 / 328 explicit only, 312 deferred, 314 on `loginLockout` or `passwordStrength` explicitly `none`, order 328 · 311 · 314 · S-001, neutral texts); patch 53 built: gap S-004 brute-force login (314) on `bruteForceExposed`, between S-002 and S-001, M-S-LOCK-001 / M-S-PWD-001 marked where the fields show them (the mapper reads with the flows), examples unchanged — item 8 done; patch 52 built: gap S-003 hard-coded credentials (328) and gap S-002 credentials the same on every device (311), before S-001, M-S-CRED-001 / -002, examples unchanged; patch 51 built: the matcher reads fields with the element's visibility context in the analysis graph (`graphVisibilityContexts`, `MatchScope.visibility`), D7 takes a slot back with the same scope (the guard of patch 49 replaced), `credentialFacts` / `bruteForceExposed` · item 8 update part built (patch 50: gap T-006 unpatchable device on an explicit `none`, T-004 on `manual_local` only with unset assumed `manual_local` (D6); gap D-002 update-induced outage on an explicit automatic delivery (D8), before D-001; examples unchanged) · review of fb1e9013 (patch 49): guard — no gap template reads the match scope (the slot is taken back without it, the winner chosen with it); a winner change in a slot taken back is a review reason like any other; for item 8 the credential gaps 311/328 go before S-001 in the catalogue (§5) · D7 built (patch 48: functional_block / airGapped give a slot back to a gap set as a fact; only gap facts compete for it; examples unchanged) · review of 489fb5c5 (patch 47): every endpoint of a certificate flow answers (a silent one keeps the item open), CRL / OCSP count only for a CA-issued certificate (self-signed: DFD warning) · step 5 built (patch 46: F-7 `certificateIssuer`, `certificateRevocation`, item 7 done) · step 4 built (patch 45: CR 1.8 type B, item 6 done) · the ticket of a measure names the further causes, in the project language (patch 44) · review of 46abd2bc (patch 43): a renewal over a secure channel protects only where the element offers one (`offeredSecureChannels`, shared with the DFD warning), M-T-007 / M-I-006 marked where proposed · step 3 built (patch 42: gap I-008 / I-009, M-I-UPD-001 / M-I-KEY-001, read in `update-key-exposure.ts` through the predicate; examples unchanged) · step 2b built (patch 41: risk dialog and report) · step 2a built (patch 40: the slot rule of D1, `furtherCauses`,
review reason `furtherCause`, a file of 0.21 reviewed once, the threat dialog; catalogue version 3;
examples: 3 Headlamp slots — the 2 SmokeDetector slots of the second review are not generated,
their processes are `functional_block`, which drops S); third review: step-4 notes (the answer
needs an AND of conditions; certificate flows answered by their endpoints) · D1 – D6 confirmed (user, with the second review of the other
instance): a new further cause is a review reason of its own; the rule holds when the winner is
no gap template (the only case in the examples: 5 slots); further causes stored with kind,
domain and id; D6 frees `none` by T-004 matching only `manual_local` (unset assumed
`manual_local`); a short certificate lifetime counts as revocation · review of 7ec6bf2f (the other instance, checked against the code,
the examples and the standards): D2 kept with a corrected reason; D1 widened (every matching gap
template, assumed ones too, and the further causes named), D3 only on an explicit `none`, D4 with
renewal and revocation apart, D5 matrix only with issuer and revocation as two fields, D6 only on
an explicit `none` (else 5 threats of cnc-ref change); new ids gap I-008 / I-009 (I-002 exists on Process /
Multiprocess in the general catalogue, I-003 on other element types); step 0: the review flag compares the
template's catalogue, not only its id (patch 38) · v0.1 · 2026-12-30 · design for 0.22 items 6 (M, model coverage stage 2:
`updateEncryption`, `keyRenewal`), 7 (M, F-7 certificate management) and 8 (L, EMB-2b update /
credential templates). One design because the three items read the same properties and their
threats compete for the same slots (checklist: "items 6 – 8 together"). Decisions D1 – D6 (§7)
as revised in v0.2 — confirmed by the user 2026-12-30; item 6 is specified to build, items 7 and 8
to the level their decisions need.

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
- **No prompt for an unset value**: the three DFD warnings react to set values only (renewal in
  plain, over a channel the element does not offer, in an update that is not encrypted — the
  last one also when the element is not updated at all). Nothing asks for an unset
  `updateEncryption` or `keyRenewal`.
- **Template ids repeat across catalogue domains.** I-001, I-002 and I-003 exist in the general
  catalogue for Process / Multiprocess (or DataFlow); gap I-001 shares its id with general
  I-001 (data leak from the process). Free I ids: I-008 – I-012, I-016.
- **The review flag compared the id only** (`referenceChanges`): a regenerated threat that
  switches from general I-001 to gap I-001 kept its rating without a review flag — the gap 5c
  closed for the component review basis. Fixed before item 6 (step 0, patch 38): the template's
  catalogue (`templateRef` kind and domain, detected from the stored text where the threat has
  no reference yet) is compared as well. The examples show no such switch today (drift before
  and after identical).
- **T-004 and an unset `updateMechanism`**: T-004 matches `none` / `manual_local` with the FX-7
  rule — unset counts as `none` (assumed). All 5 T-004 threats of cnc-ref come from an unset
  mechanism.
- **No measure** in the catalogue encrypts update packages or renews keys.
- **Standards** (paraphrased): EN 18031-1 SUM-2 asks only for integrity and authenticity of an
  update; its guidance points to confidential communication (SCM-3) when an update carries
  confidential cryptographic keys. EN IEC 62443-4-2/prAA CR 3.10 and RE(1): updatable,
  authenticity and integrity — no confidentiality. CR 1.8 (SL-C 2 – 4) applies where the
  component takes part in a PKI; its recommended artefacts include key management and the
  certificate lifecycle. CR 4.1 is the confidentiality of information in transit and at rest.

## 3. Item 6 — `updateEncryption` and `keyRenewal` (stage 2)

### 3.1 Threats

Two gap templates (new ids: the general catalogue has I-002 on the same element types, I-003 elsewhere), both **I** on Process and Multiprocess (the consequence is disclosure — of
the firmware and what it carries, of the keys), in `shared/threats-gap.json`:

| Template | Matches | Threat (sense) | Measures |
|---|---|---|---|
| gap I-008 (EMB3D TID-215) | `updateEncryption: none`, read where shown | Update packages are readable in transit and at rest: firmware, embedded secrets and IP are exposed, and the image can be analysed for the next attack | new M-I-UPD-001 (encrypt update packages; per device where they carry device secrets), M-T-007 (signed updates — encryption does not replace it) |
| gap I-009 | renewal exposes the keys: `keyRenewal: plaintext`, **or** `encrypted_update` while the update is explicitly not encrypted (`updateEncryption: none`, read where shown — D3) | New keys or certificates travel in plain: whoever reads the renewal impersonates the element | new M-I-KEY-001 (renew keys only over an authenticated, encrypted channel or inside an encrypted update; keys unique per device), M-I-006 (keys in protected storage) |

- **Unset = no threat** (R-2, D2): the keys match only an explicit value, as `systemClass`
  does, not the FX-7 "weak when unset" of `weak()`. An unencrypted update is no weakness by
  itself where the package carries nothing secret. (No DFD warning asks for the unset value —
  see §2; a hint for it is not part of item 6.)
- **Renewal in an encrypted update on an element that is not updated** (`updateMechanism`
  unset or `none`, so `updateEncryption` is hidden): no threat — the model contradicts itself,
  no key travels; the existing DFD warning (`KEY_RENEWAL_UPDATE_NOT_ENCRYPTED`) says so (D3).
- **Read through the predicate**: the matcher gets the two values from `readModelField` with a
  visibility context built from the element (both conditions are element-local), so a hidden
  value never matches. The derived case of I-009 is a context key of its own
  (`keyRenewalExposed: true`, computed from both fields in the same place), not a second
  template — one threat per cause.
- **Built (patch 42)**: one module, `features/threats/services/update-key-exposure.ts`, reads both
  fields through `readModelField` with a context of the element alone (guard test: the two
  conditions touch nothing but the element) and gives the matcher (`matchesUpdateKeyContext`,
  keys in `MATCHED_CONTEXT_KEYS`) and the mapper (`updateKeyImplementedMarks`) the same facts;
  the R-3 source guard lists `threat-types.ts` (the template context type) as declarative. The
  new measures carry no `affectsProperties` (no closed-loop "apply") and no `iec62443` reference
  — CR 1.8 is step 4, CR 4.1 stays unchanged (§3.2). Slot results: I-008 or I-009 as a fact
  wins; gap I-001 (key storage assumed software-only where the element authenticates) becomes a
  further cause; with both, I-008 wins in catalogue order and I-009 is a further cause.
- **Review of 46abd2bc (patch 43).** (1) "Over a secure channel" protects the renewal only where
  the element offers a channel — one reading, `offeredSecureChannels` in shared, for the `usesKeys`
  condition, the DFD warning `KEY_RENEWAL_NO_CHANNEL` and `renewalProtected`; a test checks that
  the DFD warns exactly where the renewal is not protected, so CR 1.8 (step 4) cannot say yes
  where the DFD warns. (2) What I-008 / I-009 propose besides is marked from the model: M-T-007
  by a signed update mechanism (`signed_local`, `signed_ota`; not `vendor_only`, `mdm_managed`,
  `ci_cd` — they say who or how it is delivered, not that it is signed), M-I-006 by key storage
  in hardware (TPM, secure element, HSM; not the OS keychain, not custom). These two marks only
  mark a measure the template proposes (`markWhereProposed`), they are not appended to other I
  threats — results dump: no example changes.
- **Mitigation effects** (D-29, `implemented-controls-mapper.ts`): `updateEncryption` per type /
  per device marks M-I-UPD-001 implemented; `keyRenewal` secure channel, on site, or encrypted
  update with an encrypted update marks M-I-KEY-001 implemented. The threats do not fire then
  anyway; the marks matter where a measure is proposed by another template (the slot rule of
  D1).
- **The slot** (D1): an element with software-only key storage (gap I-001) **and** an
  unencrypted update (gap I-008) has two gap causes in the I slot. Today one wins and the other
  is lost — also when the storage is unset and gap I-001 only assumed, because a fact outranks an
  assumption, so there is not even a tie. The rule of D1: the slot winner proposes the measures
  of **every** gap template that matches the element, fact or assumption — as a `safetyFunction`
  template does today (`ranked.filter(isSafety)` in `slotWinner`) — and the threat names the
  further causes: `Threat.furtherCauses` (additive, rule 5) holds their template references
  (kind, domain and id — the id alone is not enough: in Headlamp the winner embedded D-001 hides
  gap D-001); the threat dialog, the risk dialog and the report show their cause texts in the
  reader's language (the display rule of item 5b — no composed text is stored, so conversion and
  translation keep working).
- **A new further cause is a review reason of its own** (second review): the rating then
  covers more than before, and with the same winner the template comparison of step 0 sees
  nothing. A cause that appears in `furtherCauses` with an unchanged winner marks the threat for
  review (regeneration merge, drift "changed", reconciliation) under its own reason
  (`furtherCause`); a cause that disappears flags nothing (the rating covered it, nothing is
  left unrated) — the dialog lists the current causes. Tested both ways.
- **Files of 0.21** (third review) know no `furtherCauses`: at the first regeneration every
  hidden gap cause is new, and the threat is flagged for review once — the old rating did not
  know the cause. The drift banner counts these threats as changed until then. Release note.
- **The winner need not be a gap template.** The rule reads every matching gap template of
  the slot, whatever wins it. In the examples this is the only case today. The results dump
  against `results-dump/0.21` (patch 40) shows 3 slots: Headlamp MP-1, MP-4, MP-5 — embedded
  D-001 ← gap D-001, one measure (M-D-004) and one verification (V-D-005) more each. The second
  review expected 2 more (SmokeDetector P-9, SmokeDetector-leveled P-2.5: embedded S-002 ← gap
  S-001); the template rule would give them, but these processes are `functional_block`, and the
  STRIDE rule drops their S slot (`modifyProcessStride`) — no S threat, nothing to carry. The
  test fixture `SmokeDetector.tara.json` (not an example) changes in one T slot (gap T-001 as a
  further cause). Result change for the release note: the 3 Headlamp slots; catalogue version
  3.

### 3.2 Matrix

- **CR 1.8** (type C today, targets the public-key users): becomes **B** with three checklist
  items — "certificate policy and best practice followed", "keys and certificates are renewed",
  "revoked certificates are recognised (revocation or a short lifetime)". Only the second is
  answered: *yes* by `keyRenewal` secure channel / on site / encrypted update with
  `updateEncryption` set and not `none` (the same rule as M-I-KEY-001). `keyRenewal` says nothing
  about revocation, so the third stays open (D4); plaintext and not possible leave the second
  open (the DFD warning names why). Item 7 answers the revocation item (§4).
- **Two prerequisites for step 4** (third review): (1) the checklist answers (`answers` →
  `yesIf`) combine their conditions with OR; "encrypted update **and** the update encrypted"
  needs an AND form — test: `encrypted_update` with `updateEncryption: none` leaves the item
  open. (2) CR 1.8 targets public-key use on DataFlows too, `keyRenewal` lives on Process /
  Multiprocess only: for a certificate flow its endpoints in scope must answer — test: a
  certificate flow whose endpoint sets no `keyRenewal`, another element answering yes → the item
  stays open. The examples have no such flow, the dump would not show the error.
- **Built (patch 45).** `ChecklistAnswer.yesIfAll` (AND groups beside the OR list `yesIf`) and
  `ChecklistAnswer.viaEndpoints` (an applicable flow answers through its endpoints in scope of
  the answer's element types that meet `when` — here `usesKeys`; every such endpoint must answer
  yes, none: open; an endpoint outside the scope does not answer). The renewal item reads
  `keyRenewal` on site · secure channel with `tlsTermination` not none · encrypted update with
  `updateEncryption` per type / per device — a test checks it against `renewalProtected` of the
  threat marks over all combinations. The type check of the rules covers `yesIfAll`.
- **Result (results dump against 0.21).** CR 1.8 now evaluates like CR 1.9, which has the same
  targets as type B: met with the checklist where every public-key user is decided
  (Pump Station, Simple_Test_Project-IEC62443: met by the model instead of by M-S-002); **unknown** where flows leave
  `endpointAuthentication` unset (D-19: an element of unknown applicability blocks "met") —
  Simple_Test_Project, EN50742-A and -B from needs-statement; SmokeDetector, its leveled and
  its two import variants from met through M-S-002 (SmokeDetector: the planned run) (a type C row was met by the
  mitigation as a whole; a type B row is covered element by element, D-29). CR 1.9 is unknown in
  the same files for the same flows. No SL vector changes. Release note.
- **CR 3.10 RE(1)** unchanged — encryption is not authenticity or integrity; a signed but
  unencrypted update meets it (prAA, EN 18031 SUM-2).
- **CR 4.1** unchanged for now — the matrix rows are about flows and stores; an update is
  neither in the model. The I-008 / I-009 risks carry the confidentiality of the update and the
  keys. EN 18031 SCM-3 / SUM-2 come with the EN 18031 module (roadmap §3.3), which reads the
  same two fields.

### 3.3 Result change (rule 1, release note)

New threats and measures only where an element **sets** `updateEncryption: none` or a renewal
that exposes the keys — none of the examples does, so their threats and risks stay as they are.
The matrix row CR 1.8 changes from C to B in every project with public-key use: 10 example files
use certificate or mTLS authentication; the results dump compares the matrix too
(`dumpCompliance`), so its CR 1.8 rows change — the expected difference of step 3, checked
against `results-dump/0.21`.

## 4. Item 7 — F-7 certificate management (CR 1.8, CR 1.9)

The coverage document (§818) planned one field `certificateManagement` (self-signed · own CA ·
PKI with revocation). That mixes two questions (review of 7ec6bf2f): **who issues** the
certificate and **whether a revoked one is recognised** — an own CA without revocation has the
same gap as a self-signed certificate. IEC 62443-4-2:2019 CR 1.9 (paraphrased) allows
self-signed certificates when they are deployed to every peer that validates them over an
otherwise secured way and trusted only if present in the peer's trust list; revocation must be
considered in both cases, and where it cannot be checked a short certificate lifetime can
compensate. Hence two fields on Process / Multiprocess, shown where certificates are used (the
`usesKeys` condition restricted to certificates):

- `certificateIssuer`: self-signed, deployed to the peers · own CA · external PKI;
- `certificateRevocation`: none · revocation list (CRL) · online status (OCSP) · short lifetime.

Matrix: CR 1.8 B — the revocation item answered by `certificateRevocation` other than none —
a short lifetime counts as answered (CR 1.9 names it as the compensation where revocation cannot
be checked), so the matrix shows no gap that is none; the
policy item stays a checklist item. CR 1.9 (type B today) gains the answer for its revocation
check from the same field. Threat effect: none for now (D5 = b); a later S gap would hang on the
missing revocation (`certificateRevocation: none`), not on the issuer. Built after item 6.

**Built (patch 46).** Condition `usesCertificates`: a certificate / mTLS login, or a TLS (server,
mutual) or application-level channel (OPC UA runs on certificates); VPN / IPsec, SSH and other
methods hold keys (`usesKeys`), not necessarily certificates — the fields are not shown there.
Wherever they are shown, `keyRenewal` is too (test). Revocation: CRL, OCSP or a short lifetime
answer the item; **"none" fails it** (a gap naming the element, or the flow for CR 1.9) — the
explicit statement that a revoked certificate is not recognised, where the standard asks for
the check or its compensation; unset leaves it open. CR 1.9 gains a third checklist item (the
revocation check, in 2019 a separate point of CR 1.9); its targets are flows, so it is answered
by the flow's endpoints in scope that use certificates (`viaEndpoints`, `when: usesCertificates`;
CR 1.8 the same for its revocation item). The issuer is documentation (field register `DOC`) —
it answers no checklist item: the policy item stays to confirm. Results dump: only the two
files where CR 1.9 is met show the new item (Pump Station, Simple_Test_Project-IEC62443); no
example sets the fields.

**Review of 489fb5c5 (patch 47).** (1) A certificate flow's endpoints were filtered by
`usesKeys` / `usesCertificates`: an endpoint that shows neither a channel nor a certificate
login was skipped, and the other one answered for the flow — also for `mutual_tls`, where both
ends hold a certificate. The flow itself says the endpoints take part, so every Process /
Multiprocess endpoint in scope answers now (`viaEndpoints: true`, the condition is gone); where
the field is hidden, it reads unset and keeps the item open — the same for a VPN-only endpoint
(channels are a multi-select: the analyst adds TLS). (2) A self-signed certificate has no CA to
publish a revocation: CRL / OCSP answer the item only with the issuer "own CA" or "external
PKI" (unset issuer: open too); a short lifetime answers it whatever the issuer. Self-signed with
CRL / OCSP is a contradiction the DFD names (`CERTIFICATE_REVOCATION_SELF_SIGNED`). The issuer
is read by the matrix and the DFD now (field register: calculation). Results dump: no example
changes.

## 5. Item 8 — EMB-2b templates (outline)

| TID | Property | Slot | Note |
|---|---|---|---|
| 210 unpatchable device | `updateMechanism: none`, **explicit only** — gap T-006 (patch 50) | T (Multiprocess, Process) | EMB3D design §4.5: own template, so "no fix possible" and "forged fix" stay apart (D6). T-004 matches `manual_local` only, and an unset mechanism is assumed `manual_local` (`weak(…, "manual_local")`) instead of `none`: unset and `manual_local` keep T-004 (the 5 threats of cnc-ref stay), an explicit `none` meets only the new template — T-004's signing measures do not come along for a device without updates. Delivered together with the new template (else `none` would lose its gap for a while) |
| 215 unencrypted update | `updateEncryption: none` | I | = gap I-008 of item 6 |
| 217 update-induced DoS | `updateDelivery: automatic`, **explicit only** (D8), read where shown (an updated element) | D (Process, Multiprocess) | gap D-002: an update that bricks or stops the device mid-operation. Before gap D-001 in the catalogue: on a tie of facts the outage an update causes names the threat, the missing backup is a further cause (D1) |
| 311 default credentials | `defaultCredentials: universal`, **explicit only** (D9) | S (Process, Multiprocess) | credentials the same on every device — password, PIN or key (the field is shown wherever the element authenticates, certificate logins included); before S-001 |
| 312 credential change abuse | — | — | **deferred** (D9): no field says whether a change needs the current authenticator; `authenticatorChangeable` says only that it can be changed. Roadmap §5 |
| 314 brute force | `loginLockout: none` **or** `passwordStrength: none`, **explicit only**, each where shown — derived key `bruteForceExposed` (`credential-exposure.ts`), read with the flows (D9) | S (Process, Multiprocess) | measures for the lockout and for the password rules, each marked implemented where its field shows it; the interface lockout already modulates brute force (CM-5a) |
| 328 hard-coded credentials | `defaultCredentials: universal` **and** `authenticatorChangeable: no`, explicit only | S (Process, Multiprocess) | two constraints: more specific than 311 — it names the threat, 311 is a further cause, without an order rule; no own value |

The S slot gets up to four gap causes (S-001, 311/328, 312, 314); D1 (measures and further
causes of every matching gap template) keeps them all in one threat. On a `functional_block`
Process or an `airGapped` Multiprocess the S slot (and I on the Multiprocess) is skipped; a
credential gap set as a fact takes it back (D7), and only the gap facts compete for it — the new
templates enter `threats-gap.json` so D7 sees them. **Order** — gap facts of equal specificity
tie, and the catalogue order names the threat (D1): 311/328 (default / hard-coded credentials),
the usual larger problem, go before S-001, so a device with local accounts and a universal default
password is headed by the default password, S-001 a further cause; the order of 312, 314 and
S-001 is reasoned in the item-8 patch, with a test per pair. The credential fields are
stage-1 fields (no R-2 promise); whether an unset value counts as weak (FX-7) is decided per
template at item 8, measured on the examples. Each template: measures, mitigation effects, the displacement guard (`template-displacement.ts`), the
catalogue guards (`catalog-unreachable-templates.test.ts`), text in en + de.

## 6. Steps

| Step | Content | Item | State |
|---|---|---|---|
| 0 | The review flag compares the template's catalogue (`templateRef`, detected from the text without one), not only its id | before 6 | patch 38 |
| 1 | This design (v0.1 patch 37, v0.2 patch 39 after the review of 7ec6bf2f) | 6 – 8 | patches 37, 39 |
| 2a | The slot rule of D1 (`furtherCauses` with kind, domain, id; measures of every matching gap template, also under a non-gap winner), review reason `furtherCause` for a new cause (merge, drift, reconciliation; a 0.21 file once), nothing for a removed one, shown in the threat dialog; catalogue version 3; results dump: the 3 Headlamp slots of §3.1 | 6 | patch 40 |
| 2b | The further causes in the risk dialog (cause box of both tabs, UI language) and the report (a line "Further cause: …" under the threat description, report language; Markdown, AsciiDoc, HTML, StrictDoc, PDF); the ticket text of a measure ("*Further cause:*" after "*Cause:*", project language like the stored texts — review of 46abd2bc) | 6 | patches 41, 44 |
| 3 | Context keys through the predicate (`updateEncryption`, `keyRenewalExposed`), gap I-008 / I-009, M-I-UPD-001 / M-I-KEY-001, mitigation effects, tests (R-2 per field, hidden field, slot) | 6 | patch 42 |
| 4 | CR 1.8 as B (policy · renewal answered by `keyRenewal` · revocation), with an AND form for checklist answers and certificate flows answered by their endpoints (§3.2); field register (`keyRenewal`, `updateEncryption` → threats + compliance); release note; tick item 6 | 6 | patch 45 |
| 5 | F-7: `certificateIssuer`, `certificateRevocation`, CR 1.8 / CR 1.9 answers; no threat (D5) | 7 | patch 46 |
| 6d | D9 infrastructure: the matcher reads registered fields with the element's visibility context in the analysis graph — `graphVisibilityContexts` (shared; the builder of the form and the matrix, fed with the leaves and the resolved flow endpoints of a leveled DFD), `MatchScope.visibility` set by `elementMatchScope` (own module, shared by the generator and the strategy); D7 takes a slot back with that scope (replaces the guard of patch 49); `credentialFacts` / `bruteForceExposed` read through the predicate; field register | 8 | patch 51 |
| 6e | 311 / 328: gap S-003 (`universal` + not changeable; M-S-CRED-002 fixed credentials out of the firmware, M-S-CRED-001 own credentials per device) and gap S-002 (`universal`; M-S-CRED-001), both before S-001 and with the general S measures they displace; V-S-CRED-001 / -002; keys `defaultCredentials`, `authenticatorChangeable` read through the predicate (`credential-exposure.ts`); texts en + de, neutral (password, PIN or key); results dump: no example changes | 8 | patch 52 |
| 6f | 314 brute force: gap S-004 on `bruteForceExposed` (login limit M-S-LOCK-001, password rules M-S-PWD-001, the general S measures; V-S-LOCK-001 / V-S-PWD-001), between S-002 and S-001; the measures marked implemented where `loginLockout` / `passwordStrength` show a limit / rules — only where proposed, read with the flows (`credentialImplementedMarks`, the generator hands the mapper the visibility context); own test cases (the examples have no S slot at the elements concerned); results dump: no example changes | 8 | patch 53 |
| 6b | Review of fb1e9013: guard that gap templates read no match scope (`location`, `safetyFunction`, `edge`, `peer`); winner change in a slot taken back (I-008 → I-001: review reason template, id and note kept) | before 8 | patch 49 |
| 6a | D7: a slot skipped by `functional_block` (S, R) or `airGapped` (S, I) comes back when a gap template matches the element by facts (`gapReclaimableSkips`, `gapFactTemplates`); only those gap facts compete for it (`MatchScope.reclaimedGapSlot`, D1 among them); the security goals still decide; `getStrideCategories` reports `reclaimed`; results dump: no example changes | before 8 | patch 48 |
| 6c | EMB-2b update part: gap T-006 (210; measures M-T-UPD-001 update path for the support period, M-T-UPD-002 compensation where no update is possible, M-OPS-001, and the general T measures it displaces; V-T-UPD-001 support concept), T-004 on `manual_local` only with unset assumed so; gap D-002 (217; M-D-UPD-001 atomic install with fallback, M-D-UPD-002 controlled maintenance window and staged rollout, M-D-014; V-D-UPD-001 interrupted / failing update); `updateDelivery` read through the predicate (`update-key-exposure.ts`); results dump: no example changes | 8 | patch 50 |
| 6g | D10: DFD notices (a) weakness on a decomposed multiprocess (`EL_DECOMPOSED_WEAKNESS`, check from the gap templates) and (b) a guessable login nobody verifies (`DF_LOGIN_NOT_VERIFIED`); results unchanged. Review of a6a46865: (a) quiet for a template a leaf inside matches too, threat titles instead of ids, neutral closing; (b) names the target as the alternative place; examples corrected | 8b | patches 54, 55 |
| 6 | EMB-2b credential part: 311/328, 312, 314 — per field the decision whether unset counts as weak, measured on the examples before the build | 8 | |

## 7. Decisions

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | Several gap causes in one slot (I-001 + I-008, later up to four in S) | (a) as today — the winner's cause only, the others lost · (b) the winner proposes the measures of every gap template that matches the element — fact or assumption — and names them as further causes · (c) every gap template yields a threat of its own beside the slot winner — "several threats per slot", brought forward from after 1.0 | **(b)** (v0.2: not only on a tie — an assumed gap loses to a fact without a tie and its measures were lost; also under a winner that is no gap template; a new further cause is a review reason) — no lost cause or measure, no change of the slot model or the threat identity. (c) remains the end state after 1.0 |
| D2 | Unset value | (a) no threat (R-2) · (b) weak when unset (FX-7) | **(a)** — R-2 is the stage-2 rule; an unencrypted update is no weakness by itself where the package carries nothing secret. v0.2: no DFD warning asks for the unset value (v0.1 said so wrongly) |
| D3 | Renewal "in an encrypted update" | (a) the same threat as plaintext when the update is explicitly not encrypted (`updateEncryption: none`) · (b) also when the element is not updated (unset mechanism) | **(a)** — an element without updates carries no key in an update: a contradiction in the model, the DFD warning covers it; (b) would let an unset value raise a threat, against D2 |
| D4 | CR 1.8 now | (a) B in item 6: policy, renewal (answered by `keyRenewal`), revocation as three items · (b) wait for F-7 | **(a)** — `keyRenewal` answers renewal only; a combined "renewal and revocation" item answered *yes* would be a wrong statement in the matrix |
| D5 | F-7 | (a) a threat for self-signed certificates · (b) matrix only, issuer and revocation as two fields | **(b)** — CR 1.9 allows self-signed certificates deployed to the peers; the gap is a missing revocation, whoever issues; a short lifetime is a value of `certificateRevocation` and counts as answered. A threat on `certificateRevocation: none` later, if wanted |
| D6 | TID-210 vs. T-004 | (a) own template on an explicit `none`; unset stays T-004 · (b) T-004 extended | **(a)** — two goals (availability of a fix vs. integrity of the update); explicit only, so cnc-ref (5 T-004 from an unset mechanism) does not change; T-004 on `manual_local` only with unset assumed `manual_local`, so `none` carries no signing measures |
| D9 | EMB-2b credentials (TID-311, 312, 314, 328) | 311 / 328 unset = weak or explicit · 312 now or deferred · 314 unset = weak or explicit, one field or two · order in the S slot | **311 explicit only** on `universal`; **328** on `universal` + `authenticatorChangeable: no`, explicit only, no own value; **312 deferred** (no field for "change needs the current authenticator"); **314 explicit only** on `loginLockout: none` or `passwordStrength: none` (both fields, as the EMB3D design names them — a weakness set in either raises the threat, D7's aim); order **328 · 311 · 314 · S-001** (what cannot be fixed, what is the same on every device, unlimited guessing, the account model). Unset stays open in the matrix, an explicitly weak value raises a threat — as D2 / D8: with two assumptions 311 or 314 would head the threat without evidence (user, with the review of 2a86083a). Texts neutral: password, PIN or key. Measured: `defaultCredentials` / `authenticatorChangeable` shown and unset on 25 elements, in 5 per-element S slots; `loginLockout` / `passwordStrength` shown only through flows — the matcher reads them with the visibility context of the analysis graph (patch 51). No example sets a value: results unchanged, own test cases. A flow drawn to a decomposed multiprocess on Top shows the login fields in the form of the multiprocess, while the threats read the leaf it reaches (SmokeDetector-leveled: DF-9 at MP-2 / P-2.7) — D10 |
| D8 | TID-217: unset `updateDelivery` | (a) explicit `automatic` only · (b) unset counts as automatic (FX-7) | **(a)** — a stage-2 field under R-2 like `updateEncryption` (D2); an automatic installation is a choice the analyst states, not the worst case of an unknown one; no example sets the field |
| D10 | A weakness the analysis does not read where it is set: (a) on a decomposed multiprocess (threats read the leaves; the matrix reads the multiprocess through the property view, so e.g. `loginLockout: none` on MP-2 fails CR 1.11 without a threat), (b) a guessable login ending at a process that does not authenticate (nobody in the model verifies it) | (a) hide the fields where the analysis does not read them · (b) a DFD notice, results unchanged · (c) the analysis reads the decomposed multiprocess | **(b)** (user, with the review of bab1fb82): two warnings, no result change, no field hidden. **(a)** a decomposed multiprocess whose own settings match a gap template by facts (the check asks the threat catalogue — `gapFactTemplateIds`, supplied by the app; no field list of its own) — the notice names the threats (title in the UI language — the check returns domain and id; gap templates are element templates) and asks to set the value on the process inside that it concerns; a template a leaf inside (any depth, read with the analysis context) matches as well is not named — the weakness is analysed there (review of a6a46865, patch 55). **(b)** a flow with a guessable endpoint authentication (password, pairing, MFA, biometrics) ends at a Process with `authenticationRequired: no` (a Multiprocess with `boundaryAuthentication: none`), and no flow from there to a process carries an authentication — set it on the flow to the verifying process, or correct the target's authentication if it verifies the login itself. Measured on the examples: (a) none; (b) SmokeDetector DF-39 → P-11, SmokeDetector-leveled DF-9 → P-2.7, Headlamp DF-2 (pairing) → MP-1 (`boundaryAuthentication: none`). The examples corrected (patch 55): Headlamp MP-1 unset (it receives a certificate and a pairing flow, the field takes one value; results unchanged); in both SmokeDetector files the internal maintenance session to the verifier (DF-13b) carries `password` — threats unchanged, CR 1.7 / CR 1.7 RE(2) n/a → unknown at the verifier, CR 1.11 unknown with the verifier added, CR 1.8 / CR 1.9 no longer unknown for the flow. After that (b) appears in no example |
| D7 | A skip of `functional_block` (Process: S, R) or `airGapped` (Multiprocess: S, I) against a gap set on the element (`accountManagement: local_only`, `updateEncryption: none`, …) | (a) as today — the skip wins, the set weakness yields no threat · (b) the slot comes back when a gap template matches by facts · (c) a DFD warning instead of a threat | **(b)** (user, with the review of 0871ac49) with two rules: **winner** — in a slot taken back only gap templates matched by facts compete; no general, systemClass or technology template and no assumed gap, nor their measures; among several gap facts D1 holds (a tie on facts: catalogue order, the others are further causes). Without the rule the WLAN driver of SmokeDetector (P-9) with local accounts got embedded S-002 "controller identity spoofing on the field bus" — the general threat the analyst excluded with `functional_block`, S-001 only under it. **Scope** — only these two skips; those of interfaces, chip boundaries and flows stay (there a protection does not apply to the type). An assumption (unset field) takes nothing back; the security goals still decide; classic mode unchanged; per element only (per interaction the categories come from the flow). (c) is neither rated nor linked to measures. Measured: no example changes (P-9 and P-2.5 set `authenticatorStorage`, an I gap — I is not skipped by `functional_block`; `accountManagement` is unset there); with `local_only` on P-9: +1 S threat, gap S-001 |

## 8. Open points

- **Login fields on a decomposed multiprocess** (found with D9, 2027-01-01) — decided as D10.
  The DFD form reads a page as drawn: a login flow drawn to a decomposed multiprocess on Top
  (SmokeDetector-leveled: DF-9, password, at MP-2) shows the login fields on the multiprocess.
  The threats read the leaf the flow reaches — P-2.7 (id 15; P-11 in the test fixture), which
  hands the login on and does not authenticate itself; the login is verified by P-2.3 (id P-6;
  P-7 in the fixture), reached by an internal flow without an authentication. The matrix reads
  the decomposed multiprocess through the property view (`property-view.ts`): with
  `boundaryAuthentication: password` and `loginLockout: none` on MP-2, CR 1.11 shows a gap while
  no threat arises. The D10 notices name both cases; with the internal flow set to password and
  `loginLockout: none` on the verifier, gap S-004 arises there and CR 1.11 fails there (test
  `d10-decomposed-notices.test.ts`).

