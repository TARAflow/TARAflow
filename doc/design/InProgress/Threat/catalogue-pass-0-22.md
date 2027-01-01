# Catalogue pass 0.22 (items 9 – 12)

**Status:** v0.1 · 2027-01-01 · item 9 decided (D11, review of the other instance, checked) and
built in patch 57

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

`catalog-unreachable-templates.test.ts` lists 33 element slots (30 templates besides T-006).
Checked each for a case that is genuinely different **and** a model field that tells it apart:

- No field: general S-004 credential stuffing, S-005 system identity spoofing, T-002 process
  state tampering, T-004 data-flow replay, T-006 data-store injection, T-007 system
  configuration tampering, R-003 audit log tampering, R-006 multiprocess repudiation, I-002
  process memory disclosure, I-004 traffic metadata, D-005 data-store deletion, D-007
  multiprocess exhaustion, E-002 insecure direct object reference, E-003 environment
  manipulation, E-006 cross-boundary escalation; embedded T-002 firmware readback, T-013
  memory-isolation bypass (same context as T-012 by design), E-004 system escalation; physical
  I-014 – I-016 (chip side channels, measures merged in 0.21 patch 29). They stay manual
  alternatives; their winner proposes their measures (0.21 items 48 / 49).
- A field exists, but it marks a measure of the winner as implemented today, and a context of
  its own would replace the general threat of the slot: general S-003 session hijacking
  (`sessionControl`), D-002 crash via malformed input (`inputValidation`), I-006 backup
  disclosure (`backupEnabled`), embedded T-003 counterfeit chip (`supplyChainTrust`), embedded
  I-002 firmware extraction via debug readback (`debugInterfaceLocked`). **After 1.0**, with
  several threats per slot (roadmap §5) — there they can stand beside the general threat
  instead of replacing it.

### 1.4 Checked and not built

- **Write-only OT flows** (review): per element, a Modbus flow with `accessMode: write_only`
  falls to general T-003 (or the cable template T-009) because T-011 asks for read-write.
  Per interaction it is covered: embedded T-001 matches the OT protocols whatever the access
  mode (the review named T-008 — not needed there). Adding `write_only` to T-011 would
  propose M-T-010, whose property effect is `accessMode: read_only` — impossible on a command
  flow. The fitting fix is an element template like interaction T-001 (OT protocol, any access
  mode, without M-T-010); it differs from general T-003 only by M-I-007 and V-IF-T-001 and the
  title. No example has such a flow. Open point, not 0.22.
- **Protocol lists** of element T-011 and interaction T-001 / T-008: eight OT protocols. Of the
  DFD's fieldbus group, EtherNet/IP, BACnet, BACnet/IP, HART-IP, DeviceNet, ControlNet,
  Foundation Fieldbus, HART, LonTalk and OPC DA are missing. Which of them fit "unauthorised
  write access" needs a look per protocol (HART rides on a 4 – 20 mA loop, OPC DA on DCOM).
  No example uses them. Open point, not 0.22.

### 1.5 Tests

- `catalog-displacement.test.ts` (unchanged) holds M-T-002 in T-004.
- `threat-catalog-version.golden.test.ts`: SmokeDetector hash.
- Results dump against HEAD: the 10 threats of §1.1 lose M-T-010, nothing else.
