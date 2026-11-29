# DFD Element Properties — Guide

This guide explains the ideas behind the properties of DFD elements. The full list of fields, with labels, allowed values and what each field affects, is generated from the code:

- [dfd-element-properties.en.md](dfd-element-properties.en.md) — English
- [dfd-element-properties.de.md](dfd-element-properties.de.md) — German

Read this guide once; use the generated reference to look up a field.

---

## 1 · Why properties matter

A DFD without properties says *what talks to what*. The properties say *how*: which technology, which protection, how exposed. TARAflow reads them to decide which threats apply, how feasible an attack is, which compliance requirements are met and what goes into the report.

Every field has exactly one declared **effect** (see the *Effect* column of the reference):

| Effect | Meaning | Example |
|---|---|---|
| calculation | Read for a result: threat generation, the threat catalogue, compliance evidence, a deriver, a validator | `authenticationRequired` on a Process selects Spoofing threats |
| documentation | Shown in the report, no influence on the analysis | `owner`, `notes` |
| pending | Read by nothing yet; the decision is open | `securityControls` on a Process |

The register behind this column is `src/shared/models/field-purpose-register.ts`. A guard test makes sure that no field exists without a declared effect, so no field is entered without a reason.

## 2 · Unset is a value

A field that is not filled in is **unset**: absent, empty, `not_specified` or an empty selection. Unset never means "no protection" — it means "not known". Threat generation and compliance treat an unset control as not proven.

Some fields are only shown when they make sense, e.g. password rules only when the element authenticates users with a password. A hidden field is read as unset, even if it still holds an old value. This keeps an earlier answer from quietly influencing the analysis after the context changed.

## 3 · Exposure: logical and physical

TARAflow uses two separate scales. They answer different questions and must not be mixed.

### Exposure Level (EL) — how far away can an attacker be?

Carried by data flows and interfaces; boundaries give a default (`defaultExposureLevel`).

| Level | Meaning | Typical example |
|---|---|---|
| EL0 – Internal | Inside the machine enclosure, no external access possible | SPI bus between two chips on one board |
| EL1 – Physical | Physical access required | UART debug pins, USB service port, locked cabinet |
| EL2 – Local | Local network segment | Fieldbus, machine Ethernet, Modbus TCP in the cell |
| EL3 – Adjacent | Factory network, VPN, partner or OT network | OT/IT transition zone, plant Wi-Fi |
| EL4 – Public | Internet or other untrusted public network | Remote access, cloud backend |

### Physical Exposure Level (PEL) — how hard is it to touch?

Carried by physical boundaries, sensors and actuators.

| Level | Meaning | Typical example |
|---|---|---|
| PEL0 – Inaccessible | Only by destruction: potted, welded, decap required | Potted HSM |
| PEL1 – Deep Internal | Several physical barriers | JTAG behind two nested enclosures |
| PEL2 – Internal | One barrier: open the housing, unlock the cabinet | LAN port inside the device housing |
| PEL3 – Surface Accessible | Reachable from outside without opening anything, but not directly usable | Service flap, recessed socket |
| PEL4 – Exposed | No barrier, usable immediately | Touchscreen, outdoor USB port |

Higher means more exposed on both scales.

### Cause and effect

`location` (where a connector sits or which medium a flow uses) is the **cause**; `exposureLevel` is the **effect**. TARAflow derives the exposure level from the surrounding trust boundary and the location. You may override it, but an override that sets a flow *below* its boundary's level needs a rationale (`exposureLevelRationale`), and the source is recorded (`exposureLevelSource`).

## 4 · Three kinds of boundaries

Each boundary answers its own question. Draw all three where they apply; they do not replace each other.

| Boundary | Question | Protection through |
|---|---|---|
| Trust Boundary | Who trusts whom? | Firewall, authentication, policy |
| Chip Boundary | What hardware isolation exists? | MPU, TrustZone, debug fuses, secure boot |
| Physical Boundary | Who can physically reach this? | Enclosure, lock, badge, seal |

- A **Chip Boundary** is connectable: a data flow may end at it through an Interface placed on its edge.
- A **Physical Boundary** is a spatial container and not connectable. Elements that overlap it are inside it; interaction through it is modeled with an Interface on its edge.
- A **Trust Boundary** is crossed by data flows. A flow that crosses it without protection is flagged.

## 5 · Derived values and rationales

Many values have a sensible default that TARAflow derives (exposure level from the boundary, access model of a data store from its technology). The rule is the same everywhere:

1. Keep the derived value when it fits.
2. When you deviate, say why in the matching `…Rationale` field.
3. The source of the value (`…Source`: derived or manual) is stored with it.

The same applies when you exclude something from the analysis: `assumedTrusted` and `excludeFromThreatGen` on a data flow each need their rationale. These rationales are part of the audit trail (IEC 62443-4-1) and are what a reviewer asks for first.

## 6 · Safety fields

Elements that can contribute to harm carry `safetyRelevant` and, when set, a `safetyRationale`. Data flows additionally carry `safetyFunction` and `crossesSafetyBoundary`. These fields connect the DFD to the hazard analysis; how harm is rated and carried into the security analysis is described in [taraflow-safety-model.md](taraflow-safety-model.md).

## 7 · Multiprocess: black box and inner view

A Multiprocess either has a child page with its own DFD, or it stays a black box (`noChildPage`). As a black box it carries the most important properties of its inner processes and data stores itself (`innerInputValidation`, `innerEncryptionAtRest`, …), so threat generation and compliance can still work without the detail.

## 8 · Changing a property (for developers)

When you add, rename or remove a field:

1. Change the interface in `src/features/dfd/models/element-properties.ts` or `transducer-properties.ts`.
2. Add label, help and value texts in `src/i18n/locales/en/dfd.json` and `de/dfd.json`.
3. Declare its effect in `src/shared/models/field-purpose-register.ts` (sensors and actuators are not in the register yet).
4. Run `npm run gen:property-reference` and commit the two generated files. The unit test `property-reference.test.ts` fails until you do.
