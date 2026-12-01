# Phase 1 — DFD modeling

**Goal:** a leveled data flow diagram with every component, flow, interface and boundary relevant to security, and the properties that drive threat generation.
**Process reference:** [tara-process.md § Phase 1](../../reference/tara-process.md#phase-1--dfd-modeling)
**TARAflow tab:** DFD

This is the most important phase. Every threat and every risk later is placed on this diagram; what is missing here is missing everywhere.

## Ask

Block 1 — context

- Which people interact with the product (operator, service technician, administrator)? Locally or remotely?
- Which other systems does it talk to (PLC, cloud, update server, service laptop, sensors, actuators)?
- Which safety functions or safety controllers are involved?

Block 2 — inside the product (ask for an architecture or block diagram first)

- Processors and chips (MCU, SoM, FPGA, secure element), what runs on them (bare metal, RTOS, Linux).
- Software parts (bootloader, application, web server, protocol stacks, update mechanism).
- Stored data (configuration, keys and certificates, logs, firmware images, calibration).

Block 3 — interfaces and flows

- Every external interface: connector, protocol, direction, who uses it, whether it is reachable in operation.
- Debug and service ports (JTAG, SWD, UART, USB service port) — present, locked or disabled in production?
- Internal buses that cross a chip or board boundary (SPI, I²C, UART, CAN).

Block 4 — protection already in place

- Authentication and authorisation per interface, encryption, secure boot, signed updates, enclosure and physical access.

## Draft

1. **System context page (top level):** the product as one or more Multiprocesses, people as stick figures, neighbouring systems as external entities, each in its trust boundary. Physical boundary for the machine or cabinet where it matters.
2. **Child pages:** one per Multiprocess that needs detail. Flows that enter the Multiprocess on the top page appear again on the child page. Mark Multiprocesses that stay black boxes as such.
3. **Elements:** processes, data stores, sensors, actuators; chip boundaries around processors; interfaces where a flow crosses a chip or physical boundary.
4. **Flows:** labeled by the [labeling convention](../../reference/dataflow-labeling-convention_v3.md), DF id underneath, orthogonal routing.
5. **Properties:** set the properties that have an effect (*calculation* in the [reference](../../reference/dfd-element-properties.en.md)) for every element: technology, protocol, authentication, encryption, exposure, debug interface state, safety relevance. Leave a property unset rather than guessing; list what you could not set.
6. **Numbering:** P-1, DS-1, EE-1, DF-1, IF-1, TB-1, …; on child pages P-1.1, DS-1.1, DF-1.1.

**Repository mode:** build the diagram pages and elements with the services used in `src/tests/examples/` (see `pump-station-diagram.ts`); open the result and check the validation messages.
**Chat mode:** ask the user for a DFD export first and produce the import file in the same shape: draw.io XML plus element properties, and for child pages the page tree (format 1.1, TARAflow 0.20.2-beta or later). Keep the page ids of the export. See [`agent-guide.md` § 4](../agent-guide.md#chat-mode).

## Review

| Part | Check |
|---|---|
| Facts | Every component, interface and flow exists as drawn; nothing is missing. |
| Facts | Protocols, directions and the state of debug ports are correct. |
| Assumptions | Every property set from an assumption is acceptable. |
| Proposals | Boundaries are where the user sees them (trust, chip, physical). |
| TARAflow | The DFD tab shows **no errors**. Every warning left is either fixed or explained in one sentence the user agrees with. Ask the user to send the list of messages. |
| TARAflow | Every Multiprocess either has a balanced child page or is a black box. |

## Gate

The user approves the DFD: no errors, every remaining warning explained. Remind the user: this is the version the threats will be generated from.

## Common mistakes

- Drawing the cloud, the PLC or the service laptop in detail although they are outside the scope — they are external entities.
- Forgetting the physical path: debug ports, USB service port, removable media, cables in the field.
- A flow crossing a boundary without an interface.
- Data stores without the data they hold — Phase 2 needs it for the assets.
