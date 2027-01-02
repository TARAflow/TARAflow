# Catalogue pass 0.22 (items 9 – 12)

**Status:** v0.2 · 2027-01-01 · item 9 decided (D11, review of the other instance, checked) and
built in patch 57; v0.2: counts of §1.3 corrected, the open points of §1.4 became items 9a / 9b;
item 10 (D12) built in patch 58; items 9a / 9b (D13) built in patch 59

Items 9 – 12 of `release-0-22-progress.md`: catalogue follow-ups of 0.21 that change results
(rule 1, before the RC). This document records what was checked and decided per item.

## 1. Item 9 — embedded T-006 and the other manual alternatives

### 1.1 Facts (checked 2027-01-01)

- Embedded T-006 *OT protocol data tampering* (Process, Multiprocess) asks for `technology`
  `protocol_stack` / `driver` only. Embedded T-004 *firmware tampering* asks for the same key
  with seven values, these two included — same specificity, earlier in the catalogue: T-004
  wins every slot, T-006 is a manual alternative (create-threat dialog,
  `catalog-unreachable-templates.test.ts`).
- 0.21 patch 30 merged T-006's measures into T-004 (M-T-002, M-T-010, V-IF-T-001) so none was
  lost. M-T-002 (digital signatures for data) T-004 would need anyway: the displacement rule
  (0.21 item 49) asks it to carry the measures of the general T-001 / T-002 / T-007 it
  displaces, which propose M-T-002. V-IF-T-001 (physical tamper inspection) verifies T-004's
  own M-IF-T-001 (physical tamper detection). M-T-010 (*restrict the flow to read-only —
  disable write / command registers*) describes a data flow; a bootloader, an RTOS task or a
  bare-metal process does not need it.
- The OT protocol data is already covered on the **data flow**: per element embedded T-011
  *unauthorised write access via OT protocol* (Modbus, Profibus, Profinet, DNP3, CANopen, S7,
  IEC 61850 with `accessMode` read-write or unset; M-T-010, M-T-001, M-I-007, M-T-002;
  V-IF-T-001) and T-014 for on-board and vehicle buses (SPI, I²C, UART, CAN, LIN); per
  interaction embedded T-001 (the OT protocols, any access mode), T-002 (the buses) and T-008
  (the OT protocols read-write).
- Examples: 8 processes with `protocol_stack` / `driver` (SmokeDetector and its leveled
  variant), none with an OT protocol flow; the Modbus flows of Pump Station end at a
  Multiprocess without `technology`. Stored embedded T-004 threats with M-T-010: 10 in 4
  examples (Simple_Test_Project-IEC62443 1, SmokeDetector 4, SmokeDetector-leveled 4,
  SmokeDetectorCase 1) — bootloader, RTOS task and bare-metal processes; in none of their risks
  M-T-010 is selected.

### 1.2 Decision D11

| # | Question | Options | Decision |
|---|---|---|---|
| D11 | Embedded T-006 with a context of its own | (a) a derived key "an OT protocol flow without cryptographic integrity" on the process, T-006 wins the T slot over T-004 · (b) T-006 stays a manual alternative, T-004 gives back what does not fit | **(b)** (review of the other instance, checked): (a) duplicates the data-flow threats of §1.1 and, with one threat per slot, would replace the firmware tampering threat on every protocol-stack process by the protocol threat — the firmware threat applies there just as well; no example could confirm the rule, and it needed a new key with a protocol list of its own. **T-004 drops M-T-010** (it belongs to the OT data flow, T-011 / T-008); M-T-002 stays (displacement rule), V-IF-T-001 stays (verifies M-IF-T-001). The review proposed to drop M-T-002 too — the displacement guard refuses that, rightly |

Result change (release note): 10 embedded T-004 threats in 4 examples lose the proposal
M-T-010; none of them selected it. Catalogue version stays 3 (hash of the SmokeDetector
fixture only).

### 1.3 The other manual alternatives

`catalog-unreachable-templates.test.ts` lists 33 element slots of 24 templates — 23 besides
T-006 (review of b3738970; v0.1 said 30). Checked each for a case that is genuinely different
**and** a model field that tells it apart:

- No field: general S-004 credential stuffing, S-005 system identity spoofing, T-002 process
  state tampering, T-004 data-flow replay, T-006 data-store injection, T-007 system
  configuration tampering, R-003 audit log tampering, R-006 multiprocess repudiation, I-002
  process memory disclosure, I-004 traffic metadata, D-005 data-store deletion, D-007
  multiprocess exhaustion, E-002 insecure direct object reference, E-003 environment
  manipulation, E-006 cross-boundary escalation; embedded T-002 firmware readback, T-013
  memory-isolation bypass (same context as T-012 by design), E-004 system escalation — 18.
  They stay manual alternatives; their winner proposes their measures (0.21 items 48 / 49).
- A field exists, but it marks a measure of the winner as implemented today, and a context of
  its own would replace the general threat of the slot: general S-003 session hijacking
  (`sessionControl`), D-002 crash via malformed input (`inputValidation`), I-006 backup
  disclosure (`backupEnabled`), embedded T-003 counterfeit chip (`supplyChainTrust`), embedded
  I-002 firmware extraction via debug readback (`debugInterfaceLocked`) — 5. **After 1.0**,
  with several threats per slot (roadmap §5) — there they can stand beside the general threat
  instead of replacing it.
- Not in the list: physical I-014 – I-016 (chip side channels) appear only in the guard's
  self-test ("bites"), as they were before 0.21 patch 29 gave them contexts of their own; they
  are reachable.

### 1.4 Checked and not built

- **Write-only OT flows** (review): per element, a Modbus flow with `accessMode: write_only`
  falls to general T-003 (or the cable template T-009) because T-011 asks for read-write.
  Per interaction it is covered: embedded T-001 matches the OT protocols whatever the access
  mode (the review named T-008 — not needed there). Adding `write_only` to T-011 would
  propose M-T-010, whose property effect is `accessMode: read_only` — impossible on a command
  flow. The fitting fix is an element template like interaction T-001 (OT protocol, any access
  mode, without M-T-010); it differs from general T-003 only by M-I-007 and V-IF-T-001 and the
  title. No example has such a flow. **0.22 item 9a** (user 2027-01-01).
- **Protocol lists** of element T-011 and interaction T-001 / T-008: eight OT protocols. Of the
  DFD's fieldbus group, EtherNet/IP, BACnet, BACnet/IP, HART-IP, DeviceNet, ControlNet,
  Foundation Fieldbus, HART, LonTalk and OPC DA are missing. Which of them fit "unauthorised
  write access" needs a look per protocol (HART rides on a 4 – 20 mA loop, OPC DA on DCOM).
  No example uses them. **0.22 item 9b** (user 2027-01-01).

### 1.5 Tests

- `catalog-displacement.test.ts` (unchanged) holds M-T-002 in T-004.
- `threat-catalog-version.golden.test.ts`: SmokeDetector hash.
- Results dump against HEAD: the 10 threats of §1.1 lose M-T-010, nothing else.

## 2. Item 10 — touchscreen and D-009, the timing measure M-D-015

### 2.1 Facts (checked 2027-01-01)

- Interface D-009 *denial of service (wireless) — jams or floods the wireless channel* matched
  `interfaceType` wifi, bluetooth, nfc **and touchscreen**, with M-IF-D-002 (redundancy) only;
  it does not inherit M-IF-D-001 (*ESD, overcurrent protection, fuses*) from the general
  D-006 (not-inherited list, 0.21 patch 31). Right for radio. A touchscreen is touched by
  people and must pass ESD testing (IEC 61000-4-2) — and the wireless text does not describe
  it at all.
- M-IF-D-001 is selected in risks of Pump Station (8) and both SmokeDetector files (13);
  changing its meaning (splitting ESD off) would change what those entries say.
- M-D-015 *monitor command timing and enter the safe state on violation* bundles two things;
  embedded D-011 (motion actuator whose de-energised state is the hazard) does not inherit it —
  entering the safe state there is the hazard, the monitoring would fit. M-D-015 is selected in
  no example risk.
- Examples: one touchscreen (Pump Station `if-touch`), D-009 in both methods; one actuator
  threat with M-D-015 (Headlamp AC1).

### 2.2 Decision D12

| # | Question | Options | Decision |
|---|---|---|---|
| D12 | Touchscreen without ESD; M-D-015 bundled | (a) touchscreen out of D-009 · (b) ESD split off M-IF-D-001 as a measure of its own · (c) a D template of its own for the touchscreen | **(a)**: the touchscreen falls back to D-006 (*excessive electrical input or flooding*) with M-IF-D-001 and M-IF-D-002 — the text fits, no measure changes its meaning; overcurrent protection and fuses are harmless there. (b) would narrow 21 selected entries; (c) would duplicate D-006. **M-D-015 split**: M-D-015 now *monitor command timing / latency and raise an alarm on violation*, new M-D-016 *enter a defined safe state when the command timing is violated* (V-D-010 for both); every template with M-D-015 also proposes M-D-016, embedded D-011 (element and interaction) now inherits M-D-015 and leaves out M-D-016 only |

Result change (release note): Pump Station's touchscreen gets the general interface
denial-of-service threat instead of the wireless one (both methods; new texts, review flag
"template", M-IF-D-001 proposed; its risks keep their selected measures); actuator threats
propose M-D-016 beside M-D-015 (Headlamp AC1); motion actuators with a de-energise-to-safe
state get the timing monitoring. Catalogue version stays 3 (the guard fixtures have neither
touchscreens nor actuators — no hash moves).

### 2.3 Tests

- `threat-catalog-service.interface-applicability.test.ts`: touchscreen → D-006.
- `catalog-displacement.test.ts`: D-011 leaves out M-D-016 only (mutant without M-D-015 killed).

## 3. Items 9a / 9b — OT flows whatever the access mode, one OT protocol list

### 3.1 Facts (checked 2027-01-02)

- Six templates ask for the same eight OT protocols (Modbus RTU / TCP, Profibus, Profinet,
  DNP3, CANopen, S7, IEC 61850): element embedded T-011 (with `accessMode` read-write) and
  interaction embedded S-003, T-001, T-008 (read-write), D-002, E-002.
- Of the DFD's fieldbus group ten protocols are missing: EtherNet/IP, ControlNet, DeviceNet
  (CIP), Foundation Fieldbus, HART, HART-IP, BACnet, BACnet/IP, LonTalk, OPC DA.
- Per element an OT flow with `accessMode` read-only or write-only gets only general T-003 (or
  the cable template T-009) — T-011 asks for read-write (set, or assumed when unset). Per
  interaction it is covered: T-001 matches any access mode.
- Examples: only Modbus RTU and OPC UA flows; no example changes (dump against HEAD: 17 ×
  SAME).

### 3.2 Decision D13

| # | Question | Decision |
|---|---|---|
| D13 | Which protocols; which template for OT flows that are not read-write | **9b** — one list for all seven templates: the fieldbus group **without OPC DA**, plus Modbus RTU / TCP (17). The nine added protocols carry no authentication or integrity of their own by design (CIP without CIP Security, BACnet without BACnet/SC, HART-IP without its optional TLS, LonTalk's optional 48-bit authentication is weak). OPC DA is left out: it runs on DCOM, whose authentication is a Windows setting — present unless switched off, a configuration question the general templates cover. Modbus Security and OPC UA stay out (secured), CAN / LIN / the on-board buses stay with T-014 / T-002. Guard `ot-protocol-templates.test.ts` derives the list from the protocol registry and checks that every OT template asks for it. **9a** — new element template embedded **T-031** *OT protocol message tampering* (DataFlow, the same list, no access mode): M-T-001, M-I-007, M-T-002; V-T-001, V-T-002 — without M-T-010 (*restrict to read-only*, whose effect is `accessMode: read_only`: meaningless on a write-only command flow, already true on a read-only one). T-011 stays the winner where read-write is set or assumed (it meets two constraints, one of them assumed, and ranks above T-031 on the tie of facts) — so unset access modes keep their result; T-031 wins for read-only and write-only flows |

Result change (release note): OT flows with the nine added protocols get the OT threats per
element and per interaction; read-only and write-only OT flows get T-031 per element instead of
the general data-flow tampering threat. No example changes. Catalogue version stays 3, no
pinned hash moves.

### 3.3 Tests

- `ot-protocol-templates.test.ts`: the common list (mutant with OPC DA killed), T-031 for
  read-only / write-only without M-T-010 (mutant with M-T-010 killed), T-011 for read-write and
  unset, a newly listed protocol per element and per interaction.
- `catalog-displacement.test.ts` (unchanged): T-011 carries T-031's measures.
