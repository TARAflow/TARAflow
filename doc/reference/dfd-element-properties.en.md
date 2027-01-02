# DFD Element Properties — Reference

> Generated from the code by `scripts/property-reference` — do not edit by hand. Run `npm run gen:property-reference` after changing a property, its texts or its purpose. The rationale behind the properties is in [dfd-element-properties-guide.md](dfd-element-properties-guide.md).
>
> Deutsche Fassung: [dfd-element-properties.de.md](dfd-element-properties.de.md)

**Effect** says what a value changes: *calculation* — read by threat generation, the threat catalogue, compliance evidence, a deriver or a validator; *documentation* — shown in the report; *pending* — read by nothing yet, the decision is open.

A dash in **Label** means the field has no form label of its own: TARAflow sets it (derived, inherited or by a dialog), or it comes in by import.

## Contents

- [Process](#process) — 37 fields
- [Multiprocess](#multiprocess) — 48 fields
- [ExternalEntity](#externalentity) — 11 fields
- [DataStore](#datastore) — 21 fields
- [DataFlow](#dataflow) — 34 fields
- [Interface](#interface) — 13 fields
- [TrustBoundary](#trustboundary) — 13 fields
- [ChipBoundary](#chipboundary) — 16 fields
- [PhysicalBoundary](#physicalboundary) — 16 fields
- [Sensor](#sensor) — 20 fields
- [Actuator](#actuator) — 20 fields

## Process

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `runsAs` | Runs as | `not_specified` Not specified<br>`user` User Context<br>`admin_user` Admin User<br>`root` Root<br>`system` System Account<br>`service` Service Account<br>`guest` Guest<br>`anonymous` Anonymous<br>`contractor` Contractor | documentation |  |
| `privilegeLevel` | Privilege Level | `not_specified` Not specified<br>`root` Root / SYSTEM<br>`low` Low (User)<br>`medium` Medium (Service)<br>`high` High (Admin) | calculation (evidence-rules) |  |
| `authenticationRequired` | Authentication Required | `not_specified`<br>`no` No<br>`yes` Yes<br>`optional` Optional<br>`oauth` OAuth / OIDC<br>`saml` SAML<br>`certificate` Certificate-based<br>`apikey` API Key<br>`jwt` JWT (JSON Web Token)<br>`mtls` Mutual TLS (mTLS) | calculation (threat-catalog-service) |  |
| `tlsTermination` | Secure channel (endpoint) | multiple of: `none` None<br>`server` TLS (server)<br>`mutual` Mutual TLS (mTLS)<br>`vpn` VPN / IPsec<br>`ssh` SSH<br>`application` Application level (e.g. OPC UA Secure Channel)<br>`custom` Other method | calculation (endpoint-protection-validator, evidence-rules) |  |
| `authorizationModel` | Authorization Model | `not_specified` Not specified<br>`none` None<br>`custom` Custom<br>`rbac` RBAC (Role-Based)<br>`abac` ABAC (Attribute-Based)<br>`acl` ACL (Access Control List) | calculation (mitigations-denial.json) |  |
| `inputValidation` | Input Validation | `not_specified` Not specified<br>`none` None<br>`basic` Basic (Type checking)<br>`strict` Strict (Whitelist + Sanitization)<br>`schema` Schema Validation | calculation (evidence-rules) |  |
| `errorHandling` | Error Handling | `not_specified` Not specified<br>`silent` Silent (No details)<br>`verbose` Verbose (Stack traces)<br>`sanitized` Sanitized (User-friendly) | calculation (evidence-rules) |  |
| `securityControls` | — | text | pending |  |
| `exposedToInternet` | Exposed to Internet | yes / no | calculation (evidence-rules) |  |
| `technology` | Technology | `api` API (REST/GraphQL)<br>`batch` Batch Job<br>`ui` UI / Frontend<br>`microservice` Microservice<br>`lambda` Serverless / Lambda<br>`daemon` Background Daemon<br>`websocket` WebSocket<br>`event` Event-driven<br>`cli` CLI Tool<br>`database` Database Service<br>`cron` Scheduled Task (Cron)<br>`iot` IoT System<br>`logic_module` Logic Module<br>`rtos_task` RTOS Task (FreeRTOS, Zephyr, ThreadX)<br>`bare_metal` Bare-metal Logic Block<br>`isr` Interrupt Service Routine (ISR)<br>`state_machine` State Machine (Safety FSM)<br>`bootloader` Bootloader<br>`driver` Hardware Driver<br>`protocol_stack` Protocol Stack (CAN, Modbus, etc.) | calculation (stride-modifier, threat-catalog-service) |  |
| `processSemantic` | Process Semantic | `execution_unit` Execution Unit (OS/RTOS-isolated)<br>`functional_block` Functional Block (logical, no OS isolation)<br>`security_boundary` Security Boundary (HSM, TEE, Crypto Engine) | calculation (stride-modifier, threat-catalog-service) |  |
| `malwareProtection` | Malware Protection | multiple of: `none` None<br>`custom` Custom<br>`av_software` Antivirus / EDR Software<br>`application_whitelist` Application Whitelist<br>`code_signing` Code Signing (signed binaries only)<br>`nx_dep` NX / DEP (Hardware execution prevention)<br>`sandbox` Sandbox / Container Isolation | calculation (evidence-rules) |  |
| `failSafeOutputState` | Fail-Safe Output State | `not_defined` Not Defined<br>`unpowered` Unpowered (de-energize outputs)<br>`hold_last_value` Hold Last Known Good Value<br>`fixed_value` Fixed Safe Value<br>`dynamic` Dynamic (context-dependent) | calculation (threat-catalog-service) |  |
| `accountManagement` | Account Management | `custom` Custom<br>`local_only` Local Accounts Only<br>`ldap` LDAP Directory<br>`active_directory` Active Directory<br>`radius` RADIUS<br>`iam` Cloud IAM | calculation (threat-catalog-service) |  |
| `authenticatorStorage` | Authenticator Storage | `none` None — stores no authenticator (e.g. validates tokens issued elsewhere)<br>`custom` Custom<br>`software_only` Software Only (extractable)<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element<br>`hsm` Hardware Security Module<br>`keychain_os` OS Keychain (iOS / Android Keystore) | calculation (threat-catalog-service) |  |
| `userAccounts` | User accounts | structured | calculation (evidence-rules) | How human users log in to this element: each person with an account of their own, one login per role (e.g. operator, maintenance, admin — usual in industrial devices), or one login shared by everyone. IEC 62443-4-2 CR 1.1 accepts role- or group-based logins; CR 1.1 RE(1) (SL 2) asks for unique identification of every human user. |
| `passwordStrength` | Password strength rules | structured | calculation (credential-exposure, evidence-rules) | The rules for passwords checked here: none, rules fixed in the product, or a policy the operator can configure (minimum length, character classes). IEC 62443-4-2 CR 1.7 asks for configurable strength. |
| `passwordLifetime` | Password lifetime limits | structured | calculation (evidence-rules) | Which accounts have limits on how long a password is valid and on reusing old passwords. Only the kinds of accounts that log in with a password here are offered. IEC 62443-4-2:2019 CR 1.7 RE(1) (human users, lifetime and reuse) and RE(2) (all users); in the CRA edition RE(2) covers software processes and devices. |
| `roleMapping` | Role permissions | structured | calculation (evidence-rules) | With role-based authorization: can an authorised role (e.g. the administrator) define and change which permissions each role has, or are the roles and their permissions fixed in the product? IEC 62443-4-2 CR 2.1 RE(2) (SL 2) asks for the configurable mapping. |
| `defaultCredentials` | Initial authenticators | structured | calculation (credential-exposure, evidence-rules) | How the first passwords, PINs or keys come into being: none pre-installed (set when the device is commissioned), unique per device (random, not derived from serial number or MAC), a default whose change is enforced at first use, or one default that is the same on every device. IEC 62443-4-2 CR 1.5 a / b; ETSI EN 303 645 5.1-1 and EN 18031 AUM-5 do not allow universal defaults. |
| `authenticatorChangeable` | Authenticators changeable | structured | calculation (credential-exposure, evidence-rules) | Can passwords, PINs or keys be changed and refreshed during operation? IEC 62443-4-2 CR 1.5 c; ETSI EN 303 645 5.1-4. |
| `loginLockout` | After failed logins | structured | calculation (credential-exposure, evidence-rules) | What this element does after consecutive failed login attempts: nothing, a delay or rate limit, a lock for a period, or a lock until an administrator unlocks. It counts the attempts because it verifies the login — a port does not see logins. IEC 62443-4-2 CR 1.11 asks for a limit and a lock; ETSI EN 303 645 5.1-5 and EN 18031 AUM-6 also accept a delay. |
| `updateDelivery` | Update delivery | structured | calculation (update-key-exposure, evidence-rules) | How updates reach the element: only manually, a notification of an available update, installation on request or on a schedule, or automatically. EN IEC 62443-4-2/prAA CR 3.10 RE(2) accepts any of the last three. A mechanism that needs physical access offers manual only or notification. |
| `updateEncryption` | Update package encrypted | structured | calculation (endpoint-protection-validator, update-key-exposure, evidence-rules) | Whether the update package is encrypted, not only signed. The signature proves origin and integrity; encryption keeps the firmware and what it carries (keys, configuration) from being read. Per device: each device decrypts with its own key. |
| `keyRenewal` | Key / certificate renewal | structured | calculation (endpoint-protection-validator, update-key-exposure, evidence-rules) | How the element's keys and certificates are renewed (EN 18031 CCK, IEC 62443-4-2 CR 1.8, 4.3). New keys must not travel in plain: “unencrypted” is reported in the DFD. |
| `certificateIssuer` | Certificate issuer | structured | calculation (evidence-rules, endpoint-protection-validator) | Who issues the element's certificates (IEC 62443-4-2 CR 1.8, 1.9; EN 18031 CCK). A self-signed certificate is acceptable when it is deployed to every peer that validates it and trusted only from its trust list. |
| `certificateRevocation` | Certificate revocation check | structured | calculation (evidence-rules, endpoint-protection-validator) | How a revoked certificate is recognised (IEC 62443-4-2 CR 1.8, 1.9). A short certificate lifetime compensates where revocation cannot be checked. “None” fails the revocation item of CR 1.8 and CR 1.9. |
| `updateDefaults` | Automatic update settings | list of text | documentation | How automatic updates are set up when delivered: switched on by default, the user can switch them off, the user can postpone them. CRA Annex I (2)(c), ETSI EN 303 645 5.3-6. |
| `secureByDefault` | Secure by default | structured | calculation (evidence-rules) | Is the component delivered with — and configurable to — its secure-by-default network and security settings? IEC 62443-4-2 CR 7.6 a). Asked on the element that stands for the component: a multiprocess, or the process under evaluation. |
| `securityConfigReporting` | Security settings report | structured | calculation (evidence-rules) | Can the deployed network and security settings be read: no, through an interface (e.g. a configuration page), or as a machine-readable report? IEC 62443-4-2 CR 7.6 b) and RE(1). |
| `userDataDeletion` | Deleting user data | structured | calculation (evidence-rules) | How the user's data (personal data, user configuration, passwords and keys) leaves the component: not at all, by a delete function the user can trigger, by a reset to the supplier-defined state (factory reset), or both. ETSI EN 303 645 5.11-1, CRA Annex I (2)(m), EN IEC 62443-4-2/prAA CR 7.9 (reset). Which store is wiped how is set on the data store (deletion mechanism). The delete function is offered only where a data store holds user data. |
| `sessionControl` | — | structured:<br>`sessionLockEnabled` Session Lock after Inactivity<br>`remoteTerminationEnabled` Remote Session Termination<br>`maxConcurrentSessions` Max. Concurrent Sessions (0 = unlimited) | calculation (evidence-rules) |  |
| `updateMechanism` | Update Mechanism | `none` No update planned<br>`manual_local` Manual (local, physical access)<br>`signed_local` Signed package (local)<br>`signed_ota` Signed OTA<br>`vendor_only` Vendor-managed only<br>`mdm_managed` MDM-managed<br>`ci_cd` Automated CI/CD deployment | calculation (stride-modifier, threat-catalog-service) |  |
| `nonRepudiation` | Non-Repudiation | `none` None<br>`audit_log` Audit Log with User Identity<br>`digital_signature` Digital Signature of Actions<br>`hardware_backed` Hardware-Backed (HSM / TPM) | calculation (evidence-rules, en50742-a-rules) |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `owner` | Owner | text | documentation |  |
| `notes` | Additional Notes | text | documentation |  |

## Multiprocess

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `noChildPage` | — | yes / no | calculation (child-pages-orchestrator) |  |
| `systemClass` | System Class | `embedded_controller` Embedded Controller (PLC, CNC, Robot, ECU)<br>`scada_hmi` SCADA / HMI / DCS<br>`backend_application` Backend Application / Server<br>`gateway` Gateway / Edge Device<br>`mobile_device` Mobile / Portable Device<br>`cloud_platform` Cloud Platform / Service<br>`workstation` Workstation / Engineering PC<br>`safety_system` Safety System (SIS, Safety PLC) | calculation (stride-modifier, threat-catalog-service) |  |
| `operatingSystem` | Operating System | `none` Bare-Metal (no OS)<br>`custom` Proprietary / Custom OS<br>`rtos` RTOS (FreeRTOS, Zephyr, VxWorks ...)<br>`linux_hardened` Linux (hardened)<br>`linux_standard` Linux (standard)<br>`windows_hardened` Windows (hardened / LTSC)<br>`windows_standard` Windows (standard)<br>`ios` iOS<br>`android` Android<br>`cloud_managed` | documentation |  |
| `certificationLevel` | Certification Level | `none` None<br>`iec62443_sl1` IEC 62443 SL 1<br>`iec62443_sl2` IEC 62443 SL 2<br>`iec62443_sl3` IEC 62443 SL 3<br>`sil1` SIL 1 (IEC 61508)<br>`sil2` SIL 2 (IEC 61508)<br>`sil3` SIL 3 (IEC 61508)<br>`iso21434` ISO 21434<br>`fips140_2` FIPS 140-2<br>`cc_eal2` Common Criteria EAL 2+<br>`cc_eal4` Common Criteria EAL 4+ | documentation |  |
| `updateMechanism` | Update Mechanism | `none` No update planned<br>`manual_local` Manual (local, physical access)<br>`signed_local` Signed package (local)<br>`signed_ota` Signed OTA<br>`vendor_only` Vendor-managed only<br>`mdm_managed` MDM-managed<br>`ci_cd` Automated CI/CD deployment | calculation (stride-modifier, threat-catalog-service) |  |
| `sessionControl` | — | structured:<br>`sessionLockEnabled` Session Lock after Inactivity<br>`remoteTerminationEnabled` Remote Session Termination<br>`maxConcurrentSessions` Max. Concurrent Sessions (0 = unlimited) | calculation (evidence-rules) |  |
| `boundaryAuthentication` | Boundary Authentication | `not_specified`<br>`oauth` OAuth 2.0<br>`certificate` Certificate (PKI)<br>`apikey` API Key<br>`mtls` Mutual TLS (mTLS)<br>`none` None<br>`password` Password<br>`mfa` Multi-Factor (MFA)<br>`hardware_token` Hardware Token | calculation (threat-catalog-service, evidence-rules) |  |
| `tlsTermination` | Secure channel (endpoint) | multiple of: `none` None<br>`server` TLS (server)<br>`mutual` Mutual TLS (mTLS)<br>`vpn` VPN / IPsec<br>`ssh` SSH<br>`application` Application level (e.g. OPC UA Secure Channel)<br>`custom` Other method | calculation (endpoint-protection-validator, evidence-rules) |  |
| `authorizationModel` | Authorization Model | `not_specified`<br>`none` None<br>`rbac` RBAC (Role-Based)<br>`abac` ABAC (Attribute-Based)<br>`acl` ACL (Access Control List)<br>`capability_based` Capability-Based | calculation (mitigations-denial.json) |  |
| `exposedToInternet` | Exposed to Internet | yes / no | calculation (evidence-rules) |  |
| `remoteAccessEnabled` | Remote Access Enabled | yes / no | calculation (evidence-rules) |  |
| `airGapped` | Air-Gapped | yes / no | calculation (stride-modifier, evidence-rules) |  |
| `multiTenant` | Multi-Tenant | yes / no | calculation (stride-modifier) |  |
| `safetyRelevant` | Safety-Relevant System | yes / no | calculation (stride-modifier) |  |
| `safetyRationale` | Safety Rationale | text | documentation |  |
| `internalComponents` | Internal Components | text | documentation |  |
| `securitySummary` | Security Summary | text | documentation |  |
| `malwareProtection` | Malware Protection | multiple of: `none` None<br>`custom` Custom<br>`av_software` Antivirus / EDR Software<br>`application_whitelist` Application Whitelist<br>`code_signing` Code Signing (signed binaries only)<br>`nx_dep` NX / DEP (Hardware execution prevention)<br>`sandbox` Sandbox / Container Isolation | calculation (evidence-rules) |  |
| `accountManagement` | Account Management | `custom` Custom<br>`local_only` Local Accounts Only<br>`ldap` LDAP Directory<br>`active_directory` Active Directory<br>`radius` RADIUS<br>`iam` Cloud IAM | calculation (threat-catalog-service) |  |
| `authenticatorStorage` | Authenticator Storage | `none` None — stores no authenticator (e.g. validates tokens issued elsewhere)<br>`custom` Custom<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element<br>`hsm` Hardware Security Module<br>`system_software` System Software (extractable) | calculation (threat-catalog-service) |  |
| `userAccounts` | User accounts | structured | calculation (evidence-rules) | How human users log in to this element: each person with an account of their own, one login per role (e.g. operator, maintenance, admin — usual in industrial devices), or one login shared by everyone. IEC 62443-4-2 CR 1.1 accepts role- or group-based logins; CR 1.1 RE(1) (SL 2) asks for unique identification of every human user. |
| `passwordStrength` | Password strength rules | structured | calculation (credential-exposure, evidence-rules) | The rules for passwords checked here: none, rules fixed in the product, or a policy the operator can configure (minimum length, character classes). IEC 62443-4-2 CR 1.7 asks for configurable strength. |
| `passwordLifetime` | Password lifetime limits | structured | calculation (evidence-rules) | Which accounts have limits on how long a password is valid and on reusing old passwords. Only the kinds of accounts that log in with a password here are offered. IEC 62443-4-2:2019 CR 1.7 RE(1) (human users, lifetime and reuse) and RE(2) (all users); in the CRA edition RE(2) covers software processes and devices. |
| `roleMapping` | Role permissions | structured | calculation (evidence-rules) | With role-based authorization: can an authorised role (e.g. the administrator) define and change which permissions each role has, or are the roles and their permissions fixed in the product? IEC 62443-4-2 CR 2.1 RE(2) (SL 2) asks for the configurable mapping. |
| `defaultCredentials` | Initial authenticators | structured | calculation (credential-exposure, evidence-rules) | How the first passwords, PINs or keys come into being: none pre-installed (set when the device is commissioned), unique per device (random, not derived from serial number or MAC), a default whose change is enforced at first use, or one default that is the same on every device. IEC 62443-4-2 CR 1.5 a / b; ETSI EN 303 645 5.1-1 and EN 18031 AUM-5 do not allow universal defaults. |
| `authenticatorChangeable` | Authenticators changeable | structured | calculation (credential-exposure, evidence-rules) | Can passwords, PINs or keys be changed and refreshed during operation? IEC 62443-4-2 CR 1.5 c; ETSI EN 303 645 5.1-4. |
| `loginLockout` | After failed logins | structured | calculation (credential-exposure, evidence-rules) | What this element does after consecutive failed login attempts: nothing, a delay or rate limit, a lock for a period, or a lock until an administrator unlocks. It counts the attempts because it verifies the login — a port does not see logins. IEC 62443-4-2 CR 1.11 asks for a limit and a lock; ETSI EN 303 645 5.1-5 and EN 18031 AUM-6 also accept a delay. |
| `updateDelivery` | Update delivery | structured | calculation (update-key-exposure, evidence-rules) | How updates reach the element: only manually, a notification of an available update, installation on request or on a schedule, or automatically. EN IEC 62443-4-2/prAA CR 3.10 RE(2) accepts any of the last three. A mechanism that needs physical access offers manual only or notification. |
| `updateEncryption` | Update package encrypted | structured | calculation (endpoint-protection-validator, update-key-exposure, evidence-rules) | Whether the update package is encrypted, not only signed. The signature proves origin and integrity; encryption keeps the firmware and what it carries (keys, configuration) from being read. Per device: each device decrypts with its own key. |
| `keyRenewal` | Key / certificate renewal | structured | calculation (endpoint-protection-validator, update-key-exposure, evidence-rules) | How the element's keys and certificates are renewed (EN 18031 CCK, IEC 62443-4-2 CR 1.8, 4.3). New keys must not travel in plain: “unencrypted” is reported in the DFD. |
| `certificateIssuer` | Certificate issuer | structured | calculation (evidence-rules, endpoint-protection-validator) | Who issues the element's certificates (IEC 62443-4-2 CR 1.8, 1.9; EN 18031 CCK). A self-signed certificate is acceptable when it is deployed to every peer that validates it and trusted only from its trust list. |
| `certificateRevocation` | Certificate revocation check | structured | calculation (evidence-rules, endpoint-protection-validator) | How a revoked certificate is recognised (IEC 62443-4-2 CR 1.8, 1.9). A short certificate lifetime compensates where revocation cannot be checked. “None” fails the revocation item of CR 1.8 and CR 1.9. |
| `updateDefaults` | Automatic update settings | list of text | documentation | How automatic updates are set up when delivered: switched on by default, the user can switch them off, the user can postpone them. CRA Annex I (2)(c), ETSI EN 303 645 5.3-6. |
| `secureByDefault` | Secure by default | structured | calculation (evidence-rules) | Is the component delivered with — and configurable to — its secure-by-default network and security settings? IEC 62443-4-2 CR 7.6 a). Asked on the element that stands for the component: a multiprocess, or the process under evaluation. |
| `securityConfigReporting` | Security settings report | structured | calculation (evidence-rules) | Can the deployed network and security settings be read: no, through an interface (e.g. a configuration page), or as a machine-readable report? IEC 62443-4-2 CR 7.6 b) and RE(1). |
| `userDataDeletion` | Deleting user data | structured | calculation (evidence-rules) | How the user's data (personal data, user configuration, passwords and keys) leaves the component: not at all, by a delete function the user can trigger, by a reset to the supplier-defined state (factory reset), or both. ETSI EN 303 645 5.11-1, CRA Annex I (2)(m), EN IEC 62443-4-2/prAA CR 7.9 (reset). Which store is wiped how is set on the data store (deletion mechanism). The delete function is offered only where a data store holds user data. |
| `innerInputValidation` | Input validation | structured | calculation (evaluate-matrix) | The weakest input validation of the processes this black box contains (e.g. the firmware of a supplier module). IEC 62443-4-2 CR 3.5. Leave unset when the software is not known — the row stays open for a statement or the supplier's evidence. |
| `innerErrorHandling` | Error handling | structured | calculation (evaluate-matrix) | How the contained processes report errors — the weakest case. CR 3.7 asks that error messages give no information an attacker could use. |
| `innerFailSafeOutputState` | Output state on failure | structured | calculation (evaluate-matrix) | The state the outputs of the contained processes take on a failure or a security violation. CR 3.6 (deterministic output). |
| `innerDataClassification` | Data classification | structured | calculation (evaluate-matrix) | The classification of the most sensitive data the black box stores (configuration, keys, recipes …). Decides whether CR 4.1 / CR 4.2 apply to its data. |
| `innerEncryptionAtRest` | Encryption at rest | structured | calculation (evaluate-matrix) | How the stored data inside is encrypted — the weakest case. CR 4.1 (data at rest), CR 4.3. |
| `innerIntegrityProtection` | Integrity protection of stored data | structured | calculation (evaluate-matrix) | How the stored data and firmware inside are protected against change — the weakest case. CR 3.4, CR 3.4 RE(1) (signature). |
| `innerDeletionMechanism` | Deletion of stored data | structured | calculation (evaluate-matrix) | How data inside is deleted when it is no longer needed or the device leaves service. CR 4.2, CR 7.9 (factory reset). |
| `backupMechanism` | Backup Mechanism | `none` None<br>`manual_local` Manual Local Backup<br>`automated_local` Automated Local Backup<br>`automated_remote` Automated Remote Backup<br>`redundant_system` Redundant System (Hot-Standby)<br>`vendor_managed` Vendor-Managed | calculation (threat-catalog-service) |  |
| `nonRepudiation` | Non-Repudiation | `none` None<br>`audit_log` Audit Log with User Identity<br>`digital_signature` Digital Signature of Actions<br>`hardware_backed` Hardware-Backed (HSM / TPM) | calculation (evidence-rules, en50742-a-rules) |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `owner` | Owner | text | documentation |  |
| `notes` | Notes | text | documentation |  |

## ExternalEntity

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `entityType` | Entity Type | `user` User (Human)<br>`admin_user` Administrator (Human)<br>`service` Service / API / Cloud<br>`contractor` Contractor / Vendor<br>`iot` IoT Device (unclassified / mixed)<br>`scada_hmi` SCADA / HMI / DCS<br>`gateway` Protocol Gateway / OPC-UA Proxy<br>`operator` Operator / Machine Attendant (OT)<br>`maintenance` Maintenance Technician<br>`device_owner` Device Owner / Asset Owner<br>`remote_service` Remote Service / Cloud Diagnostics<br>`historian` Historian / Data Archive<br>`update_server` Firmware / OTA Update Server<br>`identity_provider` Identity Provider (IdP / AD / LDAP)<br>`external_system` External System (ERP / MES)<br>`bot` Bot / Automated Client / CI-CD<br>`network_device` Network Device (Switch / Router / Firewall)<br>`wireless_access_point` Wireless Access Point (WiFi / 868 MHz / LoRa)<br>`remote_access` Remote Access (VPN / Jump Host / Bastion)<br>`controller` Controller (PLC / RTU / ECU)<br>`safety_controller` Safety Controller (SIS / Safety-PLC)<br>`sensor` Sensor / Sensor Node<br>`actuator` Actuator (Valve / Siren / Relay)<br>`debugger` Debug Probe (JTAG / SWD / Lauterbach)<br>`engineering_workstation` Engineering Workstation / PLC Programming Station<br>`programming_tool` Programming Tool (Flash Programmer / Needle Adapter) | calculation (threat-catalog-service, evidence-rules) |  |
| `trustLevel` | Trust Level | `low` Low (Untrusted / Public)<br>`medium` Medium (Known Partner)<br>`high` High (Verified / Internal) | documentation |  |
| `authenticationMethod` | Authentication Method | `oauth` OAuth / OIDC<br>`saml` SAML<br>`certificate` Certificate-based<br>`apikey` API Key<br>`jwt` Signed Token (JWT)<br>`none` None (Anonymous)<br>`password` Username / Password<br>`mfa` Multi-Factor Authentication<br>`mutual_tls` Mutual TLS (mTLS) | documentation |  |
| `authorizationScope` | Authorization Scope | text | documentation |  |
| `ownership` | Ownership | `internal` Internal (Same Organization)<br>`external` External (Third Party)<br>`partner` Partner / Affiliate | documentation |  |
| `threatActor` | Assumed Threat Actor | `benign` Benign (Trusted User)<br>`curious` Curious (Low Motivation)<br>`malicious` Malicious (Active Attacker)<br>`advanced` Advanced Persistent Threat (APT)<br>`insider` Insider (Misuse / Error)<br>`compromised` Compromised Entity | documentation |  |
| `contractExists` | Contract / SLA Exists | yes / no | documentation |  |
| `rateLimited` | Rate Limited | yes / no | calculation (mitigations-denial.json) |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `owner` | Contact / Owner | text | documentation |  |
| `notes` | Additional Notes | text | documentation |  |

## DataStore

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `storedDataTypes` | Stored Data Types | multiple of: `custom` Custom<br>`credentials` Credentials<br>`keys_certificates` Keys & Certificates<br>`firmware` Firmware<br>`pii` PII (Personal Data)<br>`safety_params` Safety Parameters<br>`calibration` Calibration Data<br>`config` Configuration<br>`audit_logs` Audit Logs<br>`telemetry` Telemetry | calculation (evidence-rules, en50742-a-rules) |  |
| `dataClassification` | Data Classification | `internal` Internal<br>`public` Public<br>`confidential` Confidential<br>`restricted` Restricted<br>`secret` Secret | calculation (evidence-rules) |  |
| `encryptionAtRest` | Encryption at Rest | `yes` Yes (Algorithm not specified)<br>`none` None (Plaintext)<br>`custom` Custom Encryption<br>`aes256` AES-256<br>`tde` TDE (Transparent Data Encryption)<br>`kms` KMS (Key Management Service) | calculation (evidence-rules) |  |
| `accessControlMechanism` | Access Control Mechanism | `none` None — no access control enforced<br>`custom` Custom / proprietary<br>`process_enforced` Process-enforced (via guarding process)<br>`mpu_protected` MPU-protected (Memory Protection Unit)<br>`os_permissions` OS file / block permissions<br>`crypto_erase` Crypto-erase (encryption-as-access-control) | calculation (mitigations-denial.json) | Technical mechanism enforcing access to this store. A DataStore is passive — enforcement always lives in a guarding Process or hardware. Complements the Access Control Policy field below. |
| `accessControl` | Access Control Policy | text | documentation | Policy description: which processes or actors have read/write access and under what conditions. Complements Access Control Mechanism (the how) with the who and when. |
| `integrityProtection` | Integrity Protection (Checksums, Signatures) | `none` None — no integrity protection<br>`custom` Custom / proprietary<br>`crc` CRC — detects transmission errors, NOT targeted manipulation<br>`hash` Hash (SHA-256) — detects changes, no key required<br>`hmac` HMAC — keyed hash, manipulation-resistant<br>`signature` Digital Signature — asymmetric, strongest guarantee | calculation (mitigations-repudiation.json) | How is the integrity of stored data protected? CRC is NOT cryptographic — an attacker can recompute it after manipulation. Only HMAC and Signature provide tamper-resistance. |
| `backupEnabled` | Backup & Retention Policy Exists | yes / no | calculation (evidence-rules) |  |
| `cryptoStandard` | Cryptographic Standard | `custom` Custom / Regional Standard<br>`not_assessed` Not Assessed<br>`nist_approved` NIST Approved (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3 | calculation (threat-catalog-service) |  |
| `deletionMechanism` | Deletion Mechanism | `none` None<br>`custom` Custom<br>`crypto_erase` Crypto Erase (key deletion)<br>`overwrite` Overwrite (zeros / random)<br>`factory_reset` Factory Reset<br>`physical` Physical Destruction<br>`retention_period` Automatic Retention Period | calculation (evidence-rules) |  |
| `deletionPolicy` | Deletion Mechanism | text | documentation | Technical mechanism for secure data deletion. Note: overwrite on Flash is unreliable due to wear-leveling — prefer crypto_erase when encryptionAtRest is set. Complements the Deletion Policy field below. |
| `technology` | Technology | `database` Database (SQL/NoSQL)<br>`filesystem` Filesystem<br>`cloud` Cloud Storage (S3, Blob)<br>`cache` Cache (Redis, Memcached)<br>`queue` Message Queue<br>`blockchain` Blockchain<br>`flash` Flash Memory<br>`eeprom` EEPROM<br>`nvram` NVRAM<br>`shared_memory` Shared Memory (DPRAM, mailbox, SRAM)<br>`mmio_register` Memory-Mapped Registers (MMIO) | calculation (stride-modifier, threat-catalog-service) |  |
| `accessModel` | Access Model | `direct_access` Direct Access (passive memory/storage)<br>`communication` Communication (active service) | calculation (threat-catalog-service) | How is this store accessed? Direct Access = passive memory/storage with no responding actor (read/write). Communication = an active service that answers requests (pull). Derived from Technology by default; override with a rationale. |
| `accessModelSource` | Access Model Source | `derived` Derived from technology<br>`manual` Manually set | pending |  |
| `accessModelRationale` | Access Model Rationale | text | documentation | Required when accessModel deviates from the technology default (IEC 62443-4-1 audit trail). Example: in-process SQLite file tagged as database → direct_access. |
| `multiTenant` | Multi-tenant (Shared by multiple customers) | yes / no | calculation (stride-modifier) |  |
| `containsSafetyRelevantData` | Contains safety-relevant configuration data (EN 50742) | yes / no | calculation (stride-modifier) |  |
| `auditRecordRetention` | Audit records kept | structured | calculation (en50742-a-rules, en50742-b-rules) | How long the audit records of this store are kept. EN 50742 asks for at least five years: 8.5 (Approach B, the auditable events of CR 2.8 for the safety functions) and 7.3.4 (Approach A, the last intervention of each type). Shown only for stores that hold audit logs. |
| `safetyRationale` | Safety Rationale | text | documentation |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `owner` | Owner | text | documentation |  |
| `notes` | Notes | text | documentation |  |

## DataFlow

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `protocol` | Protocol | `custom` Custom / Other<br>`websocket` WebSocket<br>`database` Database<br>`http` HTTP<br>`https` HTTPS<br>`grpc` gRPC<br>`mqtt` MQTT<br>`amqp` AMQP<br>`file` File<br>`in_process_call` In-Process Call<br>`can` CAN Bus<br>`lin` LIN Bus<br>`modbus_rtu` Modbus RTU / ASCII (RS-232/RS-485)<br>`modbus_tcp` Modbus/TCP (Port 502)<br>`modbus_sec` Modbus/TCP Security (Port 802, TLS)<br>`uart` UART<br>`spi` SPI<br>`i2c` I2C<br>`profibus` Profibus (DP/PA)<br>`foundation_fieldbus` Foundation Fieldbus (H1/H2)<br>`dnp3` DNP3<br>`controlnet` ControlNet<br>`devicenet` DeviceNet<br>`ethernet_ip` EtherNet/IP<br>`profinet` PROFINET<br>`hart` HART<br>`lontalk` LonTalk / LonWorks<br>`bacnet` BACnet (MS/TP)<br>`bacnet_ip` BACnet/IP<br>`hart_ip` HART-IP<br>`opc_da` OPC DA / AE / HDA (legacy)<br>`canopen` CANopen (CiA 301)<br>`s7comm` Siemens S7 (S7comm)<br>`iec61850` IEC 61850 (MMS / GOOSE / SV)<br>`opc_ua` OPC UA<br>`wireless_hart` WirelessHART (IEC 62591)<br>`isa100` ISA 100.11a<br>`zigbee` ZigBee (IEEE 802.15.4)<br>`bluetooth` Bluetooth (Classic/BLE)<br>`digital_io` Digital I/O<br>`dry_contact` Dry Contact / Relay<br>`relay_output` Relay Output<br>`analog_voltage` Analog Voltage (0–10V)<br>`analog_current` Analog Current (4–20mA)<br>`pulse` Pulse / Frequency Signal<br>`pwm` PWM Signal<br>`human_input` Human Input | calculation (threat-catalog-service) |  |
| `frequency` | Frequency | `batch` Batch<br>`continuous` Continuous / Real-time<br>`periodic` Periodic (Scheduled)<br>`ondemand` On-demand<br>`event_based` Event-Based | documentation |  |
| `messageType` | Message Type | `custom` Custom<br>`credentials` Credentials<br>`firmware` Firmware<br>`pii` Personal Data (PII)<br>`config` Configuration<br>`telemetry` Telemetry<br>`measurement` Measurement<br>`command` Command<br>`status` Status<br>`alarm_event` Alarm / Event<br>`log_audit` Log / Audit | documentation |  |
| `dataClassification` | Data Classification | `internal` Internal<br>`public` Public<br>`confidential` Confidential<br>`secret` Secret | calculation (evidence-rules) |  |
| `dataTypeNotes` | Data Type Notes | text | documentation |  |
| `accessMode` | Access Mode | `read_only` Read only<br>`read_write` Read / write<br>`write_only` Write only | calculation (threat-catalog-service) | Read / write: the receiver accepts write commands — the unauthorized-write threat for field protocols. Read only and write only leave the message tampering threat of the protocol. |
| `dataMinimization` | Data Minimisation | `none` None — all data points exposed<br>`filtered` Filtered (allowlist)<br>`aggregated_only` Aggregated / anonymised only | pending | Only the data the receiver needs leaves the system (CRA Annex I (2)(g), GDPR data minimisation). |
| `volume` | Size / Volume | text | pending |  |
| `encryptionInTransit` | Encryption in Transit | `mtls` mTLS (Mutual TLS)<br>`none` None (Plaintext)<br>`vpn` VPN / IPSec<br>`ssh` SSH<br>`application` Application level (e.g. OPC UA Secure Channel)<br>`custom` Custom Encryption<br>`tls` TLS | calculation (threat-catalog-service) |  |
| `integrityProtection` | Integrity Protection | `none` None — no integrity protection<br>`custom` Custom / proprietary<br>`crc` CRC — detects errors, NOT targeted manipulation<br>`hash` Hash (SHA-256) — detects changes, no key<br>`hmac` HMAC — keyed hash, manipulation-resistant<br>`signature` Digital Signature — asymmetric, strongest guarantee<br>`aead` AEAD — authenticated encryption, manipulation-resistant | calculation (mitigations-repudiation.json) | How is the integrity of data in transit protected? Modbus RTU CRC = 'crc' — present but NOT cryptographic. Only HMAC and Signature protect against targeted MITM manipulation. |
| `endpointAuthentication` | Endpoint Authentication | `oauth` OAuth 2.0<br>`certificate` Certificate (X.509 / PKI)<br>`apikey` API Key<br>`none` None<br>`password` Password (username + password)<br>`mfa` Multi-Factor Authentication (MFA)<br>`mutual_tls` Mutual TLS (mTLS)<br>`pairing` Pairing<br>`symmetric_key` Symmetric Key (shared secret)<br>`token` Token (smart card / hardware token)<br>`biometric` Biometric (fingerprint / facial recognition) | calculation (evidence-rules) |  |
| `exposureLevel` | Exposure Level | `EL0` Internal<br>`EL1` Physical<br>`EL2` Local<br>`EL3` Adjacent<br>`EL4` Public | calculation (stride-modifier, evidence-rules) |  |
| `exposureLevelSource` | — | `derived`<br>`manual` | calculation (dfd-graph-builder) |  |
| `exposureLevelRationale` | Override Rationale | text | pending |  |
| `location` | Physical Medium / Routing | `custom` Custom / proprietary medium<br>`on_chip` On-chip (internal bus / register)<br>`on_board` On-board PCB trace (same board)<br>`in_enclosure` In-enclosure cable (sealed housing)<br>`field_cable` Field cable (M12, DIN rail, cable duct)<br>`local_network` Local wired network (OT / LAN segment)<br>`enterprise_network` Enterprise network (OT–IT boundary)<br>`wireless_local` Local wireless (WLAN / Bluetooth)<br>`internet` Public internet / WAN<br>`in_process` In-Process | calculation (threat-catalog-service) | Physical medium or routing path this flow traverses. Determines DoS attack vectors: field_cable → plug-pull DoS (seconds, no tools); wireless_local → RF jammer / 802.11 Deauth attack (no network access needed). Distinct from Exposure Level (the consequence) — location is the cause. |
| `locationRationale` | Location Rationale | text | documentation | Justify deviations from the standard location→ExposureLevel mapping. IEC 62443-4-1: documented rationale required for audit traceability. |
| `medium` | Medium | `physical` Physical (stimulus, actuation)<br>`logical` Logical (data, signal) | calculation (dfd-graph-builder, endpoint-protection-validator) |  |
| `couplingMode` | Coupling mode | `passive_stimulus` Passive stimulus (the world emits, the sensor receives)<br>`active_reflection` Active reflection (radar, LiDAR, ultrasonic)<br>`emission` Emission (laser, RF transmitter, speaker)<br>`actuation` Actuation (motor, valve, heater) | pending |  |
| `injectability` | Stimulus injection | `none` Not feasible<br>`difficult` Difficult<br>`feasible` Feasible | pending |  |
| `controllability` | Control of the environment | `uncontrolled` Uncontrolled (anyone can shape it)<br>`partially_controlled` Partially controlled<br>`controlled` Controlled (the operator controls the environment) | pending |  |
| `redundancy` | Redundancy / Fallback | `none` None — single point of failure<br>`failover` Failover — automatic switch to backup path<br>`degraded` Degraded — system continues with reduced functionality<br>`buffered` Buffered — local buffer bridges short interruptions | calculation (threat-catalog-service) | System behaviour when this flow is interrupted. Drives DoS impact: 'none' + field_cable = Critical DoS (plug-pull stops the flow, no fallback). 'degraded' = device keeps running but loses that communication path. |
| `physicalPathProtection` | Physical Path Protection | multiple of: `none` None<br>`cable_duct` Cable Duct / Tray<br>`conduit` Conduit (metal / plastic)<br>`armored_cable` Armored Cable<br>`tamper_seal` Tamper-Evident Seal on Connectors<br>`locked_cabinet` Routed through Locked Cabinet<br>`buried` Buried (underground) | calculation (threat-elimination-filter, threat-catalog-service) |  |
| `safetyFunction` | Safety Function (EN 50742) | `none` None<br>`custom` Other (describe in rationale)<br>`emergency_stop` Emergency Stop (E-Stop / STO)<br>`safety_gate` Safety Gate / Light Curtain<br>`pressure_relief` Pressure / Temperature Safety<br>`limit_switch` Limit Switch / Overflow Protection<br>`fire_gas` Fire & Gas Detection<br>`motor_protection` Motor Protection Relay | calculation (threat-catalog-service) |  |
| `crossesSafetyBoundary` | — | yes / no | pending | This flow crosses a safety boundary (one side safety-relevant, other not). Extra scrutiny required for Tampering and Information Disclosure. |
| `safetyRationale` | Safety Rationale | text | documentation |  |
| `cryptoStandard` | Cryptographic Standard | `custom` Custom / Regional Standard<br>`not_assessed` Not Assessed<br>`nist_approved` NIST Approved (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3 | calculation (threat-catalog-service) |  |
| `assumedTrusted` | — | yes / no | pending |  |
| `assumedTrustedRationale` | — | text | pending |  |
| `excludeFromThreatGen` | Exclude from automated threat generation | yes / no | calculation (stride-modifier, element-generator) |  |
| `excludeFromThreatGenRationale` | Exclusion Rationale (IEC 62443-4-1 audit trail) | text | documentation |  |
| `refines` | Refines | text | calculation (effective-model, leveled-analysis) |  |
| `abstract` | Abstract (umbrella flow, no threats of its own) | yes / no | calculation (effective-model, leveled-analysis) |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `notes` | Notes | text | documentation |  |

## Interface

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `type` | Interface Type | `custom` Custom<br>`can` CAN Bus<br>`lin` LIN Bus<br>`uart` UART<br>`spi` SPI<br>`i2c` I²C<br>`bluetooth` Bluetooth<br>`pwm` PWM<br>`ethernet` Ethernet<br>`wifi` Wi-Fi<br>`nfc` NFC<br>`fiber` Fibre Optic<br>`rs232` RS-232<br>`rs485` RS-485<br>`usb` USB<br>`jtag` JTAG<br>`swd` SWD<br>`swd_swo` SWD + SWO (Trace)<br>`jtag_trace` JTAG + ETM Trace<br>`gpio` GPIO<br>`analog_in` Analog Input<br>`analog_out` Analog Output<br>`touchscreen` Touchscreen | calculation (threat-catalog-service, stride-modifier) |  |
| `location` | Physical Location | `custom` Custom<br>`on_chip` On Chip<br>`on_board` On Board (PCB)<br>`in_enclosure` Inside Enclosure<br>`external_panel` External Panel<br>`field_accessible` Field Accessible<br>`network_port` Network Port<br>`wireless` Wireless<br>`internet_facing` Internet-Facing | calculation (threat-catalog-service) |  |
| `operationalState` | Operational State | `enabled` Enabled<br>`enabled_read_only` Enabled — Read Only<br>`sw_disabled` Disabled (Software)<br>`hw_disabled` Disabled (Hardware)<br>`permanent_disabled` Permanently Disabled | calculation (threat-elimination-filter) |  |
| `connectorType` | Connector Type | `custom` Custom<br>`rj45` RJ45<br>`sfp` SFP / SFP+<br>`m12` M12 (Industrial)<br>`usb_a` USB Type-A<br>`usb_c` USB Type-C<br>`micro_usb` Micro-USB<br>`db9` DB9 (RS-232)<br>`db25` DB25 (RS-232)<br>`terminal` Terminal Block<br>`swd_10pin` SWD 10-Pin<br>`jtag_20pin` JTAG 20-Pin<br>`gpio_header` GPIO Header<br>`pcie` PCIe | calculation (element-validator) |  |
| `connectionSpeed` | Connection Speed | `low` Low (< 1 Mbps)<br>`medium` Medium (1–100 Mbps)<br>`high` High (> 100 Mbps) | pending |  |
| `exposureLevel` | Exposure Level | `EL0` Internal<br>`EL1` Physical<br>`EL2` Local<br>`EL3` Adjacent<br>`EL4` Public | calculation (stride-modifier, evidence-rules) |  |
| `exposureLevelSource` | — | `derived`<br>`manual` | calculation (dfd-graph-builder) |  |
| `exposureLevelRationale` | Override Rationale | text | pending |  |
| `implementedControls` | — | structured | calculation (threat-elimination-filter, threat-catalog-service) |  |
| `safetyRelevant` | Safety-relevant interface (EN 50742 — e.g. programming port on Safety PLC) | yes / no | calculation (stride-modifier) |  |
| `safetyRationale` | Safety Rationale | text | documentation |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `notes` | Notes | text | documentation |  |

## TrustBoundary

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `boundaryId` | — | text | pending |  |
| `boundaryType` | Boundary Type | `cloud` Cloud Account / Tenant<br>`network` Network Boundary (DMZ, VPC)<br>`privilege` Privilege Boundary (User/Admin)<br>`organization` Organizational Boundary<br>`legal` Legal / Regulatory Boundary<br>`device` Device Boundary<br>`platform` Platform Boundary (App Sandbox ↔ OS)<br>`peripheral` Peripheral Boundary (MCU ↔ external chip)<br>`boot` Boot Boundary (Bootloader ↔ Application)<br>`debug` Debug Interface Boundary (SWD/JTAG) | calculation (stride-modifier, threat-catalog-service) |  |
| `defaultExposureLevel` | Exposure Level | `EL0` Internal<br>`EL1` Physical<br>`EL2` Local<br>`EL3` Adjacent<br>`EL4` Public | calculation (dfd-graph-builder) |  |
| `securityAssumptions` | Security Assumptions | text | documentation |  |
| `assumptionIds` | Assumptions (Item Definition) | list of text | calculation (cited-claims, concept-findings) |  |
| `boundaryControlTypes` | Boundary Controls | multiple of: `custom` Custom<br>`firewall` Firewall<br>`ids_ips` IDS / IPS<br>`data_diode` Data Diode<br>`vpn_gateway` VPN Gateway<br>`dmz` DMZ<br>`authentication_gateway` Authentication Gateway<br>`os_authentication` OS-Level Authentication (Biometric/Passcode)<br>`unidirectional_gateway` Unidirectional Gateway<br>`network_segmentation` Network Segmentation<br>`jump_host` Jump Host / Bastion | calculation (evidence-rules, compliance-report) |  |
| `customBoundaryControls` | Additional Controls | text | documentation |  |
| `monitoringEnabled` | Monitoring / Logging Enabled | yes / no | calculation (evidence-rules) |  |
| `complianceRelevance` | Compliance Relevance | text | documentation |  |
| `defaultDenyPolicy` | Default Traffic Policy | multiple of: `allow_all` Allow All (no restriction)<br>`deny_all_permit_exception` Deny All, Permit by Exception<br>`island_mode` Island Mode (full isolation capability)<br>`fail_close` Fail Close (no traffic on mechanism failure) | calculation (evidence-rules, control-value-semantics) |  |
| `owner` | Owner / Responsible Team | text | documentation |  |
| `notes` | Notes | text | documentation |  |
| `safetyZone` | Safety zone (EN 50742) | structured | calculation (property-visibility) | This trust boundary is the safety-related part of the machine (the yellow area of a grey / yellow separation). EN 50742 Approaches A and B assess the data flows crossing it and the interfaces they pass; the risks on them get EL, attacker capability and SRSL (A). Asked in EN 50742 projects. |

## ChipBoundary

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `chipType` | Chip Type | `hsm` HSM (Hardware Security Module)<br>`mcu` MCU (Microcontroller)<br>`som` SOM (System-on-Module)<br>`fpga` FPGA<br>`se` SE (Secure Element)<br>`dsp` DSP (Digital Signal Processor) | calculation (stride-modifier, threat-catalog-service) |  |
| `defaultExposureLevel` | Exposure Level | `EL0` Internal<br>`EL1` Physical<br>`EL2` Local<br>`EL3` Adjacent<br>`EL4` Public | calculation (dfd-graph-builder) |  |
| `debugInterfacePresent` | Debug Interface | `none` None<br>`custom` Custom<br>`jtag` JTAG<br>`swd` SWD<br>`swd_swo` SWD + SWO (ITM)<br>`jtag_trace` JTAG + Trace Port (ETM) | calculation (stride-modifier, evidence-rules) |  |
| `debugInterfaceLocked` | Debug interface locked / disabled in production (Fuse / OTP) | yes / no | calculation (stride-modifier, evidence-rules, threat-catalog-service) |  |
| `secureBootEnabled` | Secure Boot enabled | yes / no | calculation (stride-modifier, evidence-rules) |  |
| `firmwareProtection` | Firmware Protection | `none` None<br>`rdp_level1` RDP Level 1<br>`rdp_level2` RDP Level 2<br>`locked` Locked<br>`encrypted` Encrypted | calculation (stride-modifier, evidence-rules) |  |
| `bitstreamEncryption` | Bitstream encryption enabled | yes / no | calculation (stride-modifier) |  |
| `tamperProtection` | Tamper Protection | `none` None<br>`basic` Basic<br>`active` Active | calculation (evidence-rules, implemented-controls-mapper) |  |
| `sideChannelProtection` | Side-Channel Protection | `none` None<br>`basic` Basic<br>`certified` Certified | calculation (implemented-controls-mapper) |  |
| `supplyChainTrust` | Supply Chain Trust | `verified` Verified<br>`unverified` Unverified<br>`unknown` Unknown | calculation (stride-modifier) |  |
| `authenticatorStorage` | Authenticator Storage | `custom` Custom<br>`software_only` Software Only (extractable)<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element<br>`hsm` Hardware Security Module | calculation (threat-catalog-service) |  |
| `cryptoStandard` | Cryptographic Standard | `custom` Custom / Regional Standard<br>`not_assessed` Not Assessed<br>`nist_approved` NIST Approved (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3<br>`common_criteria` | calculation (threat-catalog-service) |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `safetyRelevant` | Safety-relevant hardware | yes / no | calculation (stride-modifier) |  |
| `safetyRationale` | Safety Rationale | text | pending |  |
| `notes` | Notes | text | pending |  |

## PhysicalBoundary

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `boundaryType` | Boundary Type | `custom` Custom<br>`device_enclosure` Device Enclosure<br>`cabinet` Cabinet / Switchgear<br>`room` Room<br>`building` Building / Facility<br>`vehicle` Vehicle / Machine<br>`tamper_zone` Tamper Zone | calculation (stride-modifier, threat-catalog-service) |  |
| `physicalExposureLevel` | — | `PEL0` Inaccessible<br>`PEL1` Deep Internal<br>`PEL2` Internal<br>`PEL3` Surface Accessible<br>`PEL4` Exposed | calculation (dfd-graph-builder) |  |
| `physicalMobility` | Device Mobility | `fixed` Fixed — cannot be removed<br>`removable` Removable — can be extracted (DIN-Rail, module)<br>`portable` Portable — can be taken offsite<br>`vehicle_mounted` Vehicle-mounted — moves with vehicle | calculation (threat-catalog-service) |  |
| `accessibility` | Accessibility | `public` Public — no barrier<br>`controlled` Controlled — key, badge, or PIN required<br>`guarded` Guarded — manned and monitored<br>`sealed` Sealed — destructive access only | calculation (threat-catalog-service) |  |
| `tamperProtection` | Tamper Protection | `none` None<br>`seal` Tamper-Evident Seal / Label<br>`switch` Tamper-Detection Switch<br>`mesh` Active Tamper Mesh<br>`potting` Epoxy Potting<br>`active_detection` Active Detection (Zeroize) | calculation (evidence-rules) |  |
| `physicalAccessControl` | Physical Access Control | `none` None<br>`biometric` Biometric<br>`key` Mechanical Key<br>`badge` Badge (RFID/NFC)<br>`badge_pin` Badge + PIN<br>`guard` Guard / Personnel Check | calculation (mitigations-physicalboundary.json) |  |
| `monitoringType` | Physical Monitoring | `none` None<br>`camera` CCTV / IP Camera<br>`alarm` Motion / Door Alarm<br>`soc` SOC-Connected Alarm<br>`guard_patrol` Guard Patrol<br>`tamper_monitoring` Electronic Tamper Monitoring | calculation (threat-catalog-service) |  |
| `customPhysicalControls` | Further Physical Controls | text | documentation |  |
| `debugInterfaceAccessible` | Debug / programming port physically accessible (JTAG, SWD, UART) | yes / no | calculation (threat-catalog-service) |  |
| `removableMediaAccessible` | Removable media physically accessible (USB, SD card) | yes / no | calculation (threat-catalog-service) |  |
| `requiresToolAccess` | Requires tool access to open (screwdriver, hex key) | yes / no | calculation (mitigations-physicalboundary.json) |  |
| `safetyRelevant` | Protects safety-relevant hardware or functions | yes / no | calculation (stride-modifier) |  |
| `safetyRationale` | Safety Rationale | text | documentation |  |
| `securityControlOwnership` | — | list of text | calculation (use-security-drift, apply-control-suggestion) |  |
| `owner` | Owner / Responsible | text | documentation |  |
| `notes` | Security Assumptions / Notes | text | documentation |  |

## Sensor

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `measurand` | Measurand | `temperature` Temperature<br>`pressure` Pressure<br>`position` Position<br>`velocity` Velocity<br>`flow` Flow<br>`optical` Optical<br>`acoustic` Acoustic<br>`chemical` Chemical<br>`electrical` Electrical<br>`other` Other<br>`unspecified` Unspecified | — |  |
| `transductionPrinciple` | Transduction principle | `optical` Optical<br>`other` Other<br>`unspecified` Unspecified<br>`capacitive` Capacitive<br>`resistive` Resistive<br>`piezoelectric` Piezoelectric<br>`magnetic` Magnetic<br>`mems_inertial` MEMS inertial<br>`ultrasonic` Ultrasonic<br>`electrochemical` Electrochemical<br>`thermal` Thermal | — |  |
| `stimulusDomain` | Stimulus domain | `optical` Optical<br>`acoustic` Acoustic<br>`chemical` Chemical<br>`other` Other<br>`magnetic` Magnetic<br>`thermal` Thermal<br>`rf` RF<br>`electric_field` Electric field<br>`mechanical` Mechanical | — |  |
| `sensingExposure` | Sensing exposure | `shielded` Shielded<br>`partially_exposed` Partially exposed<br>`exposed` Exposed | — |  |
| `signalAuthentication` | Signal authentication | `none` None<br>`plausibility_only` Plausibility only<br>`source_authenticated` Source-authenticated<br>`cryptographic` Cryptographic | — |  |
| `plausibilityCheck` | Plausibility check | `none` None<br>`range` Range<br>`range_rate` Range + rate<br>`model_based` Model-based | — |  |
| `redundancy` | Redundancy | `none` None<br>`homogeneous` Homogeneous<br>`diverse` Diverse | — |  |
| `lossDetection` | Loss detection | `none` None<br>`detected_degraded` Detected (degraded)<br>`detected_failsafe` Detected (fail-safe) | — |  |
| `safetyRelevant` | Safety relevant | yes / no | — |  |
| `safetyRationale` | Safety rationale | text | — |  |
| `safetyClassification` | Safety classification | `unassessed` Unassessed<br>`minor` Minor<br>`major` Major<br>`severe` Severe<br>`catastrophic` Catastrophic | — |  |
| `description` | Description | text | — |  |
| `type` | Device kind | text | — |  |
| `location` | Location | `internal` Internal<br>`external` External<br>`boundary_spanning` Boundary-spanning | — |  |
| `locationProvenance` | — | `derived`<br>`override` | — |  |
| `physicalExposureLevel` | — | `PEL0` Inaccessible<br>`PEL1` Deep Internal<br>`PEL2` Internal<br>`PEL3` Surface Accessible<br>`PEL4` Exposed | — |  |
| `secondaryChannelCapabilities` | Secondary channels | multiple of: `calibration` Calibration<br>`config` Config<br>`diagnostics` Diagnostics<br>`firmware_update` Firmware update<br>`health_status` Health status | — |  |
| `securityControlOwnership` | — | list of text | — |  |
| `owner` | Owner | text | — |  |
| `notes` | Notes | text | — |  |

## Actuator

| Field | Label | Values | Effect | Help |
|---|---|---|---|---|
| `actuatorClass` | Actuator class | `emission` Emission<br>`flow` Flow<br>`other` Other<br>`unspecified` Unspecified<br>`thermal` Thermal<br>`motion` Motion<br>`power_switching` Power switching<br>`dispensing` Dispensing<br>`signaling` Signaling | — |  |
| `energyDomain` | Energy domain | `electrical` Electrical<br>`other` Other<br>`unspecified` Unspecified<br>`thermal` Thermal<br>`mechanical` Mechanical<br>`hydraulic` Hydraulic<br>`pneumatic` Pneumatic | — |  |
| `hazardPotential` | Hazard potential | `low` Low<br>`medium` Medium<br>`high` High<br>`unassessed` Unassessed<br>`catastrophic` Catastrophic<br>`informational` Informational | — |  |
| `commandAuthentication` | Command authentication | `none` None<br>`source_authenticated` Source-authenticated<br>`cryptographic` Cryptographic<br>`integrity_checked` Integrity-checked | — |  |
| `safeState` | Safe state | `none_defined` None defined<br>`de_energize_to_safe` De-energize to safe<br>`energize_to_safe` Energize to safe<br>`hold_last` Hold last value | — |  |
| `failBehavior` | Fail behavior | `unassessed` Unassessed<br>`fail_dangerous` Fail-dangerous<br>`fail_safe` Fail-safe<br>`fail_operational` Fail-operational | — |  |
| `feedbackVerification` | Feedback verification | `none` None<br>`closed_loop_shared` Closed-loop (shared)<br>`closed_loop_independent` Closed-loop (independent) | — |  |
| `hardwareInterlock` | Hardware interlock | `none` None<br>`sw_bypassable` SW-bypassable<br>`independent` Independent | — |  |
| `safetyRelevant` | Safety relevant | yes / no | — |  |
| `safetyRationale` | Safety rationale | text | — |  |
| `safetyClassification` | Safety classification | `unassessed` Unassessed<br>`minor` Minor<br>`major` Major<br>`severe` Severe<br>`catastrophic` Catastrophic | — |  |
| `description` | Description | text | — |  |
| `type` | Device kind | text | — |  |
| `location` | Location | `internal` Internal<br>`external` External<br>`boundary_spanning` Boundary-spanning | — |  |
| `locationProvenance` | — | `derived`<br>`override` | — |  |
| `physicalExposureLevel` | — | `PEL0` Inaccessible<br>`PEL1` Deep Internal<br>`PEL2` Internal<br>`PEL3` Surface Accessible<br>`PEL4` Exposed | — |  |
| `secondaryChannelCapabilities` | Secondary channels | multiple of: `calibration` Calibration<br>`config` Config<br>`diagnostics` Diagnostics<br>`firmware_update` Firmware update<br>`health_status` Health status | — |  |
| `securityControlOwnership` | — | list of text | — |  |
| `owner` | Owner | text | — |  |
| `notes` | Notes | text | — |  |
