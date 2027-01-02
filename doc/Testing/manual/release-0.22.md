# Manual test: release 0.22

## Purpose

This guide tests the changes of 0.22 by hand before the release. It grows with the release:
section A covers R-17, the audit commit message with a reason per changed tab, its history and
the export for an auditor (checklist items 1–4,
[`audit-commit-reasons-design.md`](../../design/InProgress/Audit/audit-commit-reasons-design.md));
section B the paths of the main process (item 35b). Later items add their sections.

Mark every step **OK** or **Deviation** (see [Reporting](#reporting)).

## Prerequisites

- TARAflow desktop app (Electron), built from the release branch
  (`npm run build:electron-dev`).
- The `TARAflow_Examples` repository checked out next to the TARAflow repository.
- git on the command line.
- An audit repository for section A: a fresh folder with `git init`, a copy of
  `Simple_Test_Project.tara.json` in it under a name with an umlaut (for example
  `Prüfstand.tara.json`), opened in TARAflow and bound to the repository in the Audit tab. One
  step needs a second copy in a folder without any commit.

Work on copies only — never on a customer file.

---

## A. Reasons per tab (R-17)

| # | Step | Expected |
|---|---|---|
| A.1 | Audit tab of the fresh repository, before any commit. | The section *History of this file* says "No audit commit of this file yet." — no read error. A repository bound before 0.22 shows the hooks as outdated; *Install git hooks* installs version 5 (`.git/hooks/commit-msg` and `pre-commit` contain `HOOKS_VERSION=5`). |
| A.2 | Change a threat's relevance and an asset's name, save, open the commit dialog. | *Reasons per tab* lists Threats and Assets, each with its count line ("1 changed — 0 new, 1 changed, 0 deleted") and *Show changes*. Commit stays disabled until both have a reason; *Same reason for all tabs* fills both. |
| A.3 | Threats: *Catalogue* → "Review finding {finding}", fill in the placeholder; Assets: type a reason, pick the categories Correction and Other. Then pick a second template on Threats. Commit; `git log -1`. | The template's category is replaced by the second template's, a category clicked by hand stays. The message has `- Threats: Review finding …` and `- Assets: …` in the body and the trailers `Changed-Tabs: Threats (1), Assets (1)` and one `Reason: threats=…` / `Reason: assets=correction,other`. |
| A.4 | Make one change and commit it on the command line with an editor (`git commit` without `-m`), the message without a reason line for the changed tab; then with `git commit -v` and a valid message; then `git commit --amend` keeping the message. | Without the reason line the commit-msg hook refuses (`taraflow: [TARA] commit: …` naming the tab). The valid message passes, the diff of `-v` and the `#` comment lines do not count. |
| A.5 | Make a secret visible to the hook: in the project file add `"password": "x-not-real"` somewhere, `git add`, commit. | The pre-commit hook refuses with "possible secret in Prüfstand.tara.json (line …)" — the umlaut name is checked. Remove the line again. |
| A.6 | Audit settings → *Commit reasons*: add a project template with an own category, switch reasons off. Commit a change. | The template is offered in the catalogue under *Templates of this project*, its category committed as `x-…`. With reasons off the dialog says they are optional and the message carries `Reasons: not-required`. Switch reasons on again. |
| A.7 | Regenerate the threats (or open an older example that is converted), then open the commit dialog. | A tab TARAflow alone changed has its reason prefilled; the threats regeneration and the migration are offered as a suggestion with *Use* — the commit waits until you decide. *Recently used* offers the reasons of the last commits. |
| A.8 | *History of this file* after a few commits; rename the file in git (`git mv Prüfstand.tara.json Prüfstand-2.tara.json`, commit with a valid message), open the renamed file. | Every `[TARA]` commit with round, date, author, short hash, signature and the reasons per tab; the commits before the rename say "as Prüfstand.tara.json". *Changes of this commit* lists the changes per tab with the count line and the git command; the rename commit says "Renamed in this commit from …"; the first commit "First commit of the repository — every value is new." A commit made before 0.22 shows *Show message*. |
| A.9 | On a commit: *Export* → Markdown, then CSV, then HTML. Open each file (the Markdown in a viewer, the CSV in a spreadsheet, the HTML in a browser). | File names `Prüfstand-<hash>-changes.md` / `.csv` / `.html`. Each has the full hash, file, author, date, signature, the reasons per tab with their categories, the changes per tab with old and new value (a list whole, not "[3 items]") and the note "Rebuilt by TARAflow <version> …; the git diff is the truth: git diff <hash>^ <hash> -- …". The CSV opens with umlauts intact, one row per changed field; a value starting with `=` shows as text (leading `'`). The HTML shows a name typed as `<b>x</b>` literally. |
| A.10 | Run the git command of the export's note in the repository. | It shows the commit's change of the file (for the rename commit both paths). The values in the export match the diff. |
| A.11 | Make git fail in a scratch copy of the repository (Linux / macOS): `t=$(git rev-parse HEAD^{tree}); chmod 000 .git/objects/${t:0:2}/${t:2}` — only when that object is a loose file (a fresh repository without `git gc`). Open the Audit tab of that copy, then `chmod 644` the file back. | *History of this file* shows "The history could not be read from git: …" (git: the object is corrupt) — not "No audit commit of this file yet". After restoring and *Load older commits* / reopening the tab the list is back. |
| A.12 | Verify (Audit tab, Verify panel) on the repository. | No `MSG_REASON` finding for the commits made in this section; the reproducibility check covers `Prüfstand.tara.json` (the umlaut name is not skipped). |
| A.13 | Audit tab of a repository that signs, with a TARA verification recorded: switch through the sub-tabs; run Verify on *Trail check*, switch to *History* and back; open the Audit tab again later in the session. | Sub-tabs *Changes (n)*, *History (n)*, *Verification (n)*, *Trail check* — one shown at a time; the notices (repository, hooks, origin offer, commit errors) stay above them. Without signing there is no *Trail check*. Open findings put a dot on *Trail check*; the Verify result is still there after switching. The last sub-tab is the one shown again. |

## B. Files only where TARAflow works (item 35b)

Since 0.22 the main process decides which files the app may read and write: the project files
you opened and a few files of TARAflow's own in their repository
([`main-process-path-scope.md`](../../design/InProgress/Security/main-process-path-scope.md)).
Use the audit repository of section A.

| Step | Action | Expected |
|---|---|---|
| B.1 | In a repository whose hooks are missing or outdated: Audit tab → *Install hooks*. Then on the command line `ls -l .tara/hooks` and `git config core.hooksPath`. | Both hooks (`commit-msg`, `pre-commit`) written, executable (`-rwxr-xr-x`), `core.hooksPath` is `.tara/hooks`; the hook warning is gone. |
| B.2 | Linux / macOS: a second repository where `.tara` is a symlink to another folder (`ln -s /tmp/elsewhere .tara`), project opened, *Install hooks*. | Refused with a message naming the symbolic link; nothing written into the target folder. |
| B.3 | Audit settings → Signers → *Browse…* next to the public key; choose a `.pub` file. | The field shows the key line (`ssh-ed25519 AAAA… comment`). |
| B.4 | The same with a private key (without `.pub`) or any text file. | The field stays as it was and shows "This file holds no OpenSSH public key line"; typing in the field clears the message. |
| B.5 | Audit settings → signing key and push key → *Browse…* in `~/.ssh`. | The path is set as before; the key check below the field works as before. |
| B.6 | Components tab → *Import component TARA…*; the dialog lists `.tara.json` files. Import one from the same repository and one from another repository. | Both import; the drift check runs for both. |
| B.7 | Save, add a signer, record an acknowledgement, commit with the hooks installed. | Everything works as in 0.21 — no "refused" message in normal work. |
| B.8 | Close a project, move its file to another folder on the command line, open it from the recent list. | "This file lies outside the projects opened in TARAflow — choose it once in the dialog"; the open dialog starts in the old folder (or the nearest one that exists). Choosing the moved file opens it; *Cancel* opens nothing and shows no error. |
| B.9 | A machine with a component imported from **another** repository in 0.21 (path remembered then), opened in 0.22 for the first time: Components tab. | The drift chip says "Not checked — … confirm it once with Open". *Open* shows the component dialog at the remembered file; choosing it opens the component, and *Check* now shows the real drift status. Choosing another project file says "That file is not the component TARA …" and changes nothing. |
| B.10 | *Open component TARA* for a component of the **same** repository, change something, save. | Opens without a dialog and saves. |
| B.11 | Overview → source references → *Resolve* for an https URL and for a local repository path. | Both resolve as in 0.21. |

## C. Threat texts in the project language (items 5a, 5b)

Since 0.22 the generated threat texts are stored in the **project language**, not the UI
language of whoever generated them
([`threat-text-language.md`](../../design/InProgress/Threat/threat-text-language.md)). An
existing project gets its language detected from its texts when it is opened, once. Use a copy of
the examples repository (`TARAflow_Examples`, all examples English) with the hooks installed.

| Step | Action | Expected |
|---|---|---|
| C.1 | UI in German. Open `Simple_Test_Project.tara.json` from the file dialog. | Notice "Projektsprache von "…": Englisch (aus den Bedrohungstexten erkannt)". The threat texts stay English. |
| C.2 | Audit tab → *Changes*. | Only General changed: the project language (— → en). The template references the threats got are not listed (derived, like the template id); Risks unchanged. *Commit…*: General is offered "Projektsprache der Bedrohungstexte: en" — not prefilled; Threats gets no conversion sentence (no text was rewritten). Commit with it. |
| C.3 | Open the other examples once each (recent list and file dialog), commit each with the offered reason. | The same notice per example; `simple-controller/00`–`03` (no threats yet) show none and stay unchanged. Headlamp: the notice adds "18 nicht erkannte Bedrohungen behalten ihre Texte" (interface threats — names missing in their stored flow); opening it again shows no notice. |
| C.4 | Results dump of the converted examples against `results-dump/0.21` (`npm run dump:results -- TARAflow_Examples --out /tmp/d --compare doc/Testing/results-dump/0.21`). | No difference — no text was rewritten, the reference is not compared. |
| C.5 | A copy of an example: in a text editor replace the threat and attack text of two threats by the German texts of the same template (e.g. from a project generated with the German UI), remove `"language"` from `info`. Open it. | Notice "Bedrohungstexte von "…" auf Englisch übertragen: 2 Bedrohungen umgeschrieben". The two threats are English again; their risks show the English texts; no risk turns *outdated*. Audit: Threats (the two texts) and General (the language) changed — Risks is not listed (its text copies are derived, as with a regeneration). *Commit…*: Threats is offered "Bedrohungstexte in die Projektsprache übertragen (en)", General the language. Change a risk rating as well: Risks is listed and gets **no** conversion sentence. |
| C.6 | A copy with `"language": "de"` in `info` whose threats have no `templateRef` (as 0.21 saves them). Open it. | The re-check: the English catalogue texts are rewritten to German; the notice names the number. Customised threats (edited text) stay as written. |
| C.7 | A new project, UI German, generate threats. Then switch the UI to English and regenerate. | The project language is German after the first generation; the regeneration writes German texts again. (Translated display: C.9.) |
| C.8a | A copy of an example without `"language"` in `info`, made read-only (`chmod a-w`). Open it from the file dialog and, after closing, from the recent list. | Both times the project opens, marked unsaved; an error names why the file could not be written and a warning says the conversion could not be saved. The notice of the conversion follows. A read-only example that needs no conversion (already converted) opens without any message. Wait a minute with auto-save on: no further error (a failed state is not retried); a change tries again (one error). |
| C.9 | An English example open, switch the UI to German (and back). | Threat tables, threat dialog, risk table, risk dialog (with sidebar), risk matrix tooltips and the mitigation status dialog show the catalogue texts in German; customised threats as written. The file does not change (no unsaved mark, Audit: no changes). Search "Manipulation" finds the tampering threats and risks; "tampering" finds them only with the English UI. |
| C.10 | German UI, English project: threat dialog → pen on the threat text → ✓ without a change; then pen → change a word → ✓ → OK. | The first: still the catalogue text (no "customised" mark, the file keeps the English text). The second: the text as written, marked customised, stored as written (German). |
| C.11 | German UI, English project: threat dialog → pen on the **attack** text only → change a word → ✓ → OK. | The attack text as written; the threat and cause text stay German (translated per field, not reset by the "customised" mark). The drift dialog, the findings list of the Threats tab and the threat selection of *Create attack tree* show German texts too; the created tree's title is the stored (English) text. |
| C.12 | German UI, English project: Documentation tab, report language English, then German; download the PDF in German. | English report: the threat and risk texts English. German report: the catalogue texts and the risks' copies German, STRIDE names German; an edited text as written. Switch the UI to English and keep the report German: still German. The file does not change. |
| C.13 | English project with risks: General → Methodology → *Language of the threat texts* → German. | Toast "Bedrohungstexte jetzt in Deutsch gespeichert: N Bedrohungen umgeschrieben". In the file the catalogue texts and the risks' copies are German; edited texts stay; no risk turns *outdated*. Audit: General (the language) and Threats (the texts). Rename the project afterwards: no texts rewritten. Back to English: the texts are English again. |
| C.14 | New project with the German UI; another with the English UI. | `info.language` is `de` / `en` from the start (General → Methodology shows it); the first generation writes that language. |
| C.8 | Close TARAflow with a 0.21 project open (no language), start it again. | The restored project shows the notice; the conversion is written with the next save. |

## D. Updates, keys and credentials (items 6 – 8b)

The slot winner carries every gap template that matches its element — its measures and its
cause ([`update-key-credential-coverage.md`](../../design/InProgress/Threat/update-key-credential-coverage.md) §3.1, D1).

| Step | Action | Expected |
|---|---|---|
| D.1 | Open `Headlamp_ISO21434_Example.tara.json` (a copy). Threats tab. | The catalogue banner says the threats were generated with an older catalogue (version 3). The drift banner counts 3 changed threats (MP-1, MP-4, MP-5, D). |
| D.2 | Regenerate (per element). | The three D threats of MP-1, MP-4, MP-5 are flagged for review, reason "new further cause"; their rating is kept. Each proposes M-D-004 and V-D-005 in addition. No other threat is flagged. |
| D.3 | Open the threat dialog of MP-1's D threat; switch the UI between English and German. | Under the root cause: "Further causes" with the cause of gap D-001 (no backup) — in the UI language. Save: the review flag goes away. |
| D.4 | Regenerate again. | Nothing flagged (the cause is known now). |
| D.5 | Risks tab: open the risk of MP-1's D threat; look at the "before" and the "after" tab; switch the UI language. | The cause box shows "Further causes" with the same text as D.3, in the UI language, on both tabs. |
| D.6 | Doc tab: generate the report in English, then in German (Markdown and PDF). | In the per-element threats table, MP-1's D threat has a line "Further cause: …" / "Weitere Ursache: …" under its description, in the report language. Threats without further causes have none. |
| D.6b | With a tracker configured: Risks tab, the risk of MP-1's D threat, measure M-D-004 → create a ticket. | The description has "*Cause:* …" and below it "*Further cause:* …" (the missing backup), in the project language — also when the UI is in the other language. |
| D.7 | New project: a Process with update mechanism "signed OTA"; set "Update package encrypted" to "No (signed only)". Generate threats. | One I threat "Unencrypted update packages …" (gap I-008) with M-I-UPD-001 open and M-T-007 (signed updates) already implemented — the signed OTA mechanism. Set the update mechanism back to "none": the encryption field disappears, regenerate — the I-008 threat is gone. |
| D.8 | On the same Process set "Authentication Required" to "Certificate-based" and "Key / certificate renewal" to "Unencrypted"; generate. | The I threat stays gap I-008 (catalogue order); "Further causes" in the threat dialog names the key renewal (gap I-009) and the software key storage (gap I-001); M-I-KEY-001 and M-I-006 are proposed. Set the update encryption to "Yes, per device" and the renewal to "In an encrypted update package": regenerate — no I-008 / I-009 (the I threat is gap I-001 now); M-I-UPD-001 and M-I-KEY-001 are listed as already implemented. |
| D.9 | Same Process: "Key / certificate renewal" "Over a secure channel (e.g. EST / SCEP over TLS)", "Secure channel (endpoint)" "None"; regenerate. Then set "Secure channel (endpoint)" to "TLS (server)" and regenerate. | Without a channel: the DFD warns (no channel to renew over) and M-I-KEY-001 is not marked implemented. With a channel: no warning, M-I-KEY-001 listed as already implemented. |
| D.10 | Same Process: renewal "Unencrypted", "Authenticator Storage" "Secure Element"; regenerate. | The I threat proposes M-I-006 (protected key storage) as already implemented; no other I threat of the model gets M-I-006 or M-T-007 added. |
| D.11 | Compliance tab (IEC 62443-4-2), a project with a Process "Authentication Required" "Certificate-based": open CR 1.8; then set its "Key / certificate renewal" to "On site (physical access)". | CR 1.8 is type B: met by the public-key use, three items to confirm (policy, renewal, revocation). With the renewal on site the renewal item is gone; "Unencrypted" or "Over a secure channel" without a channel leave it open (no gap). Open `SmokeDetector.tara.json`: CR 1.8 is unknown — the flows without endpoint authentication are listed, as for CR 1.9. |
| D.12 | Same Process ("Certificate-based"): Communication tab. Then a Process with only "Secure channel (endpoint)" "VPN / IPsec". | "Certificate issuer" and "Certificate revocation check" appear next to "Key / certificate renewal"; on the VPN-only Process they do not (it holds keys, not certificates). |
| D.13 | On the certificate Process set "Certificate revocation check" to "Short certificate lifetime", then to "None"; Compliance tab, CR 1.8 (and CR 1.9 in a project with a certificate flow to this Process). | "Short certificate lifetime" answers the revocation item (it leaves the checklist). "None" makes the row a gap naming the element (CR 1.9: the flow). |
| D.14 | Same Process: "Certificate revocation check" "Online status check (OCSP)" with "Certificate issuer" unset, then "Own certificate authority", then "Self-signed, deployed to the peers". | Issuer unset: the revocation item stays open. Own CA: answered. Self-signed: open again, and the DFD warns that no CA publishes a revocation. |
| D.15 | A certificate flow ("Endpoint Authentication" "Certificate (X.509 / PKI)") from a Process that shows no secure channel and no certificate login to the certificate Process above (renewal on site, OCSP with own CA). | CR 1.8 renewal and revocation items and the CR 1.9 revocation check stay open — the silent endpoint must answer too. Give it "TLS (server)" and the two answers: the items leave the checklist. |
| D.16 | Per element. A Process "Functional Block (logical, no OS isolation)" with technology "Hardware Driver" in a project tagged IEC 62443; generate. Then set "Account Management" to "Local Accounts Only"; regenerate. Then clear it again; regenerate. On an "Air-Gapped" Multiprocess with update mechanism "Signed OTA" set "Update package encrypted" to "No (signed only)". | First no S threat. With "Local Accounts Only" one S threat "Local-only account management …" (gap S-001) with its own measures only — not "controller identity spoofing"; no R threat. Cleared: the drift banner names the S threat as obsolete. The Multiprocess gets an I threat, gap I-008 (no further cause from an unset key storage). |
| D.17 | Per element. A Multiprocess with "Update Mechanism" unset; generate. Then "Manual (local, physical access)", then "No update planned"; regenerate each time. A Process with "No update planned". | Unset and "Manual (local, physical access)": a T threat "Unsigned firmware update mechanism …" (gap T-004). "No update planned": instead "Unpatchable device …" (gap T-006) with the measures for an update path or compensating controls — no "signed firmware updates" measure. The Process with "No update planned" gets T-006 too. |
| D.18 | A Process with "Update Mechanism" "Signed OTA": set "Update delivery" to "Automatic"; generate. Then "Manual only"; regenerate. On a Multiprocess with "Automatic" delivery also set "Backup Mechanism" to "None". | "Automatic": a D threat "Update-induced outage …" (gap D-002) with fallback (A/B slots) and maintenance-window measures. "Manual only": gone (obsolete in the drift banner). The Multiprocess: D-002 names the threat, "no backup" (gap D-001) is a further cause with its measures. |
| D.19 | Per element. A Process with "Authentication Required" "Yes" and an S threat (e.g. an authentication goal): set "Initial authenticators" to "Same default on every device"; generate. Then also "Authenticators changeable" "No"; regenerate. Then set the Process to "Functional Block (logical, no OS isolation)"; regenerate. | "Same default": the S threat reads "Credentials the same on every device …" (gap S-002), the account gap (S-001) a further cause. With "No": "Hard-coded credentials …" (gap S-003), S-002 and S-001 further causes, review flag "template". Functional block: the S threat stays, headed by S-003 with S-002 only (the assumed S-001 is left out). The texts speak of passwords, PINs or keys. |
| D.20 | Per element. An External Entity with a flow "Endpoint Authentication" "Password" to a Process with "Authentication Required" "Yes". On the Process set "After failed logins" to "Nothing"; generate. Then "After failed logins" to "Lock until an administrator unlocks" and "Password strength rules" to "None"; regenerate. Then the flow's authentication to "Certificate"; regenerate. | "Nothing": an S threat "Brute-force login …" (gap S-004) with the measures for a login limit and password rules. Lockout set, password "None": still S-004, the login-limit measure shown as already implemented. Certificate flow: the two fields disappear from the Process form and S-004 is gone (obsolete in the drift banner). |
| D.21 | Open SmokeDetector-leveled; DFD tab, Validation. On the child page of MP-2 set "Endpoint Authentication" of the maintenance session from P-2.7 to P-2.3 to "None" and save; then back to "Password". On Top give MP-2 "Boundary Authentication" "Password", "After failed logins" "Nothing" and "Update Mechanism" "No update planned"; save. Then on P-2.3 set "After failed logins" "Nothing"; save. Open Headlamp and set MP-1 "Boundary Authentication" "None". | As opened: no warning of this kind. "None" on the internal flow: a warning on DF-9 — the login ends at P-2.7, which does not authenticate, nothing onward verifies it; set the flow or correct P-2.7. "Password" again: gone. MP-2: a warning that MP-2 is decomposed and its weaknesses raise no threat, naming the brute-force and the unpatchable-device threat by title, each in quotes (UI language). After setting P-2.3: only the unpatchable-device threat named. After generating, no threat on MP-2; the IEC 62443 matrix shows the CR 1.11 gap on MP-2. Headlamp with "None": a warning on DF-2 (pairing to MP-1). |

## E. Catalogue pass (items 9 – 12)

See [`catalogue-pass-0-22.md`](../../design/InProgress/Threat/catalogue-pass-0-22.md).

| # | Steps | Expected |
|---|---|---|
| E.1 | Per element. A Process with "Technology" "Bootloader"; generate; open its T threat. Then "Technology" "Protocol stack" and a flow "Protocol" "Modbus RTU" to it; regenerate. | Bootloader: "Embedded process firmware tampering …" with code signing, secure boot, digital signatures for data — no "restrict data flow to read-only access". Protocol stack: the process keeps the firmware threat; the Modbus flow has its own T threat "Unauthorized write access via OT protocol …" with the read-only measure. In "Create threat" on the process, "OT protocol data tampering" is offered as an alternative. |
| E.2 | Open Pump Station; regenerate (both methods). Open the D threat of the touchscreen interface. Then an Actuator (e.g. in Headlamp) and its D threat. | Touchscreen: "Interface denial of service — …" (not "wireless"), ESD / overcurrent and redundancy proposed, review flag "template"; its risks keep their measures. Actuator: "Monitor command timing/latency and raise an alarm …" and "Enter a defined safe state …" as two measures. |
| E.3 | Per element. A flow "Protocol" "Modbus RTU", "Access mode" "Write only"; generate. Then "Read / write"; regenerate. Then "Protocol" "BACnet/IP" (read / write); regenerate. Then "OPC DA". | Write only: a T threat "OT protocol message tampering …" without "restrict data flow to read-only access". Read / write: "Unauthorized write access via OT protocol …" with that measure. BACnet/IP: the same OT threat. OPC DA: the general data-flow tampering threat. |

## Reporting

Per deviation, note the step number, what happened, and a screenshot. Name the project
file and the app version (About).
