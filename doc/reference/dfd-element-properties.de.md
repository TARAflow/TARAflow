# DFD-Element-Properties — Referenz

> Aus dem Code erzeugt mit `scripts/property-reference` — nicht von Hand bearbeiten. Nach Änderungen an einer Property, ihren Texten oder ihrem Zweck `npm run gen:property-reference` ausführen. Die Begründungen stehen im englischen [dfd-element-properties-guide.md](dfd-element-properties-guide.md).
>
> English version: [dfd-element-properties.en.md](dfd-element-properties.en.md)

**Wirkung** sagt, was ein Wert verändert: *Berechnung* — gelesen von Threat-Generierung, Threat-Katalog, Compliance-Nachweis, einem Deriver oder Validator; *Dokumentation* — erscheint im Report; *offen* — wird noch nirgends gelesen, der Entscheid ist offen.

Ein Strich in **Bezeichnung** heisst: Das Feld hat keine eigene Formularbezeichnung. TARAflow setzt es (abgeleitet, vererbt oder über einen Dialog), oder es kommt über einen Import.

## Inhalt

- [Process](#process) — 37 Felder
- [Multiprocess](#multiprocess) — 48 Felder
- [ExternalEntity](#externalentity) — 11 Felder
- [DataStore](#datastore) — 21 Felder
- [DataFlow](#dataflow) — 34 Felder
- [Interface](#interface) — 13 Felder
- [TrustBoundary](#trustboundary) — 13 Felder
- [ChipBoundary](#chipboundary) — 16 Felder
- [PhysicalBoundary](#physicalboundary) — 16 Felder
- [Sensor](#sensor) — 20 Felder
- [Actuator](#actuator) — 20 Felder

## Process

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `runsAs` | Läuft als | `not_specified` Nicht angegeben<br>`user` Benutzer<br>`admin_user` Administrator<br>`root` Root / Superuser<br>`system` System-Dienst<br>`service` Dienst<br>`guest` Gast<br>`anonymous` Anonym<br>`contractor` Auftragnehmer | Dokumentation |  |
| `privilegeLevel` | Privilegien-Stufe | `not_specified` Nicht angegeben<br>`root` Root<br>`low` Niedrig<br>`medium` Mittel<br>`high` Hoch | Berechnung (evidence-rules) |  |
| `authenticationRequired` | Authentifizierung erforderlich | `not_specified`<br>`no` Nein<br>`yes` Ja<br>`optional` Optional<br>`oauth` OAuth 2.0<br>`saml` SAML<br>`certificate` Zertifikat (PKI)<br>`apikey` API-Key<br>`jwt` JWT<br>`mtls` Mutual TLS | Berechnung (threat-catalog-service) |  |
| `tlsTermination` | Sicherer Kanal (Endpunkt) | mehrere aus: `none` Keiner<br>`server` TLS (Server)<br>`mutual` Gegenseitiges TLS (mTLS)<br>`vpn` VPN / IPsec<br>`ssh` SSH<br>`application` Anwendungsebene (z. B. OPC UA Secure Channel)<br>`custom` Anderes Verfahren | Berechnung (endpoint-protection-validator, evidence-rules) |  |
| `authorizationModel` | Autorisierungsmodell | `not_specified` Nicht angegeben<br>`none` Keines<br>`custom` Benutzerdefiniert<br>`rbac` RBAC (rollenbasiert)<br>`abac` ABAC (attributbasiert)<br>`acl` ACL (Zugriffsliste) | Berechnung (mitigations-denial.json) |  |
| `inputValidation` | Eingabevalidierung | `not_specified` Nicht angegeben<br>`none` Keine<br>`basic` Basis<br>`strict` Streng<br>`schema` Schema-basiert | Berechnung (evidence-rules) |  |
| `errorHandling` | Fehlerbehandlung | `not_specified` Nicht angegeben<br>`silent` Stumm (kein Output)<br>`verbose` Ausführlich<br>`sanitized` Bereinigt | Berechnung (evidence-rules) |  |
| `securityControls` | — | Text | offen |  |
| `exposedToInternet` | Dem Internet ausgesetzt | ja / nein | Berechnung (evidence-rules) |  |
| `technology` | Technologie | `api` API (REST/GraphQL)<br>`batch` Batch Job<br>`ui` UI / Frontend<br>`microservice` Microservice<br>`lambda` Serverless / Lambda<br>`daemon` Background Daemon<br>`websocket` WebSocket<br>`event` Event-driven<br>`cli` CLI Tool<br>`database` Database Service<br>`cron` Scheduled Task (Cron)<br>`iot` IoT System<br>`logic_module` Logik-Modul<br>`rtos_task` RTOS Task (FreeRTOS, Zephyr, ThreadX)<br>`bare_metal` Bare-metal Logic Block<br>`isr` Interrupt Service Routine (ISR)<br>`state_machine` State Machine (Safety FSM)<br>`bootloader` Bootloader<br>`driver` Hardware Driver<br>`protocol_stack` Protokoll-Stack (CAN, Modbus usw.) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `processSemantic` | Prozess-Semantik | `execution_unit` Ausführungseinheit (OS-Prozess, RTOS-Task)<br>`functional_block` Funktionsblock (Bare-Metal, ISR, Logikblock)<br>`security_boundary` Security-Grenze (HSM, TEE, Crypto-Engine) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `malwareProtection` | Malware-Schutz | mehrere aus: `none` Keiner<br>`custom` Benutzerdefiniert<br>`av_software` Antivirus / EDR-Software<br>`application_whitelist` Applikations-Whitelist<br>`code_signing` Code Signing (nur signierte Binaries)<br>`nx_dep` NX / DEP (Hardware-Ausführungsschutz)<br>`sandbox` Sandbox / Container-Isolation | Berechnung (evidence-rules) |  |
| `failSafeOutputState` | Fail-Safe Ausgangszustand | `not_defined` Nicht definiert<br>`unpowered` Stromlos (Ausgänge de-energisieren)<br>`hold_last_value` Letzten bekannten guten Wert halten<br>`fixed_value` Fixer sicherer Wert<br>`dynamic` Dynamisch (kontextabhängig) | Berechnung (threat-catalog-service) |  |
| `accountManagement` | Account-Verwaltung | `custom` Benutzerdefiniert<br>`local_only` Nur lokale Accounts<br>`ldap` LDAP-Verzeichnis<br>`active_directory` Active Directory<br>`radius` RADIUS<br>`iam` Cloud IAM | Berechnung (threat-catalog-service) |  |
| `authenticatorStorage` | Authenticator-Speicherung | `none` Keiner — speichert keinen Authenticator (prüft z. B. anderswo ausgestellte Tokens)<br>`custom` Benutzerdefiniert<br>`software_only` Software (extrahierbar)<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element (ATECC608 etc.)<br>`hsm` Hardware Security Module<br>`keychain_os` OS Keychain (iOS / Android Keystore) | Berechnung (threat-catalog-service) |  |
| `userAccounts` | Benutzerkonten | strukturiert | Berechnung (evidence-rules) | Wie sich Menschen an diesem Element anmelden: jede Person mit einem eigenen Konto, ein Login pro Rolle (z. B. Bediener, Wartung, Admin — bei Industriegeräten üblich) oder ein gemeinsamer Login für alle. IEC 62443-4-2 CR 1.1 lässt rollen- oder gruppenbasierte Logins zu; CR 1.1 RE(1) (SL 2) verlangt die eindeutige Identifikation jedes menschlichen Benutzers. |
| `passwordStrength` | Regeln zur Passwortstärke | strukturiert | Berechnung (credential-exposure, evidence-rules) | Die Regeln für Passwörter, die hier geprüft werden: keine, im Produkt fest vorgegeben oder eine vom Betreiber konfigurierbare Richtlinie (Mindestlänge, Zeichenklassen). IEC 62443-4-2 CR 1.7 verlangt eine konfigurierbare Stärke. |
| `passwordLifetime` | Begrenzung der Passwort-Gültigkeit | strukturiert | Berechnung (evidence-rules) | Für welche Konten die Gültigkeitsdauer eines Passworts und die Wiederverwendung alter Passwörter begrenzt sind. Angeboten werden nur die Kontenarten, die sich hier mit Passwort anmelden. IEC 62443-4-2:2019 CR 1.7 RE(1) (menschliche Benutzer, Dauer und Wiederverwendung) und RE(2) (alle Benutzer); in der CRA-Ausgabe gilt RE(2) für Software-Prozesse und Geräte. |
| `roleMapping` | Rollen-Berechtigungen | strukturiert | Berechnung (evidence-rules) | Bei rollenbasierter Autorisierung: Kann eine berechtigte Rolle (z. B. der Administrator) festlegen und ändern, welche Rechte jede Rolle hat, oder sind Rollen und Rechte im Produkt fest vorgegeben? IEC 62443-4-2 CR 2.1 RE(2) (SL 2) verlangt die konfigurierbare Zuordnung. |
| `defaultCredentials` | Erstmalige Authentisierungsmerkmale | strukturiert | Berechnung (credential-exposure, evidence-rules) | Wie die ersten Passwörter, PINs oder Schlüssel entstehen: keine vorinstalliert (bei der Inbetriebnahme gesetzt), eindeutig pro Gerät (zufällig, nicht aus Seriennummer oder MAC abgeleitet), ein Standardwert, dessen Änderung beim ersten Gebrauch erzwungen wird, oder ein Standardwert, der auf allen Geräten gleich ist. IEC 62443-4-2 CR 1.5 a / b; ETSI EN 303 645 5.1-1 und EN 18031 AUM-5 lassen universelle Standardwerte nicht zu. |
| `authenticatorChangeable` | Authentisierungsmerkmale änderbar | strukturiert | Berechnung (credential-exposure, evidence-rules) | Lassen sich Passwörter, PINs oder Schlüssel im Betrieb ändern und erneuern? IEC 62443-4-2 CR 1.5 c; ETSI EN 303 645 5.1-4. |
| `loginLockout` | Nach fehlgeschlagenen Logins | strukturiert | Berechnung (credential-exposure, evidence-rules) | Was dieses Element nach aufeinanderfolgenden fehlgeschlagenen Anmeldeversuchen tut: nichts, eine Verzögerung bzw. Ratenbegrenzung, eine Sperre für eine Zeit oder eine Sperre bis zur Freigabe durch einen Administrator. Es zählt die Versuche, weil es die Anmeldung prüft — ein Port sieht keine Logins. IEC 62443-4-2 CR 1.11 verlangt Grenze und Sperre; ETSI EN 303 645 5.1-5 und EN 18031 AUM-6 akzeptieren auch eine Verzögerung. |
| `updateDelivery` | Update-Auslieferung | strukturiert | Berechnung (update-key-exposure, evidence-rules) | Wie Updates zum Element kommen: nur manuell, Benachrichtigung über ein verfügbares Update, Installation auf Anforderung oder nach Zeitplan, oder automatisch. EN IEC 62443-4-2/prAA CR 3.10 RE(2) akzeptiert jede der letzten drei. Ein Mechanismus mit physischem Zugriff bietet nur manuell oder Benachrichtigung an. |
| `updateEncryption` | Update-Paket verschlüsselt | strukturiert | Berechnung (endpoint-protection-validator, update-key-exposure, evidence-rules) | Ob das Update-Paket verschlüsselt ist, nicht nur signiert. Die Signatur belegt Herkunft und Unversehrtheit; die Verschlüsselung schützt die Firmware und was sie enthält (Schlüssel, Konfiguration) vor dem Auslesen. Pro Gerät: jedes Gerät entschlüsselt mit eigenem Schlüssel. |
| `keyRenewal` | Schlüssel-/Zertifikatserneuerung | strukturiert | Berechnung (endpoint-protection-validator, update-key-exposure, evidence-rules) | Wie die Schlüssel und Zertifikate des Elements erneuert werden (EN 18031 CCK, IEC 62443-4-2 CR 1.8, 4.3). Neue Schlüssel dürfen nicht im Klartext übertragen werden: „unverschlüsselt“ meldet der DFD. |
| `certificateIssuer` | Zertifikatsaussteller | strukturiert | Berechnung (evidence-rules, endpoint-protection-validator) | Wer die Zertifikate des Elements ausstellt (IEC 62443-4-2 CR 1.8, 1.9; EN 18031 CCK). Ein selbstsigniertes Zertifikat ist zulässig, wenn es allen Gegenstellen, die es prüfen, verteilt ist und nur aus deren Vertrauensliste anerkannt wird. |
| `certificateRevocation` | Prüfung auf Zertifikatswiderruf | strukturiert | Berechnung (evidence-rules, endpoint-protection-validator) | Wie ein widerrufenes Zertifikat erkannt wird (IEC 62443-4-2 CR 1.8, 1.9). Eine kurze Gültigkeitsdauer gleicht aus, wo der Widerruf nicht geprüft werden kann. „Keine“ lässt den Widerrufspunkt von CR 1.8 und CR 1.9 scheitern. |
| `updateDefaults` | Einstellungen automatischer Updates | Liste von Texten | Dokumentation | Wie automatische Updates bei Auslieferung eingestellt sind: standardmässig eingeschaltet, der Benutzer kann sie abschalten, der Benutzer kann sie aufschieben. CRA Anhang I (2)(c), ETSI EN 303 645 5.3-6. |
| `secureByDefault` | Secure by Default | strukturiert | Berechnung (evidence-rules) | Wird die Komponente mit ihren sicheren Standardeinstellungen für Netzwerk und Sicherheit ausgeliefert und lässt sie sich darauf konfigurieren? IEC 62443-4-2 CR 7.6 a). Gefragt am Element, das für die Komponente steht: ein Multiprocess oder der bewertete Process. |
| `securityConfigReporting` | Bericht der Sicherheitseinstellungen | strukturiert | Berechnung (evidence-rules) | Lassen sich die aktuellen Netzwerk- und Sicherheitseinstellungen auslesen: nein, über eine Schnittstelle (z. B. eine Konfigurationsseite) oder als maschinenlesbarer Bericht? IEC 62443-4-2 CR 7.6 b) und RE(1). |
| `userDataDeletion` | Löschen von Benutzerdaten | strukturiert | Berechnung (evidence-rules) | Wie die Daten des Benutzers (personenbezogene Daten, Benutzerkonfiguration, Passwörter und Schlüssel) die Komponente verlassen: gar nicht, über eine Löschfunktion für den Benutzer, über ein Zurücksetzen in den Lieferzustand (Factory Reset) oder beides. ETSI EN 303 645 5.11-1, CRA Anhang I (2)(m), EN IEC 62443-4-2/prAA CR 7.9 (Reset). Welcher Speicher wie gelöscht wird, steht beim Datenspeicher (Löschmechanismus). Die Löschfunktion wird nur angeboten, wo ein Datenspeicher Benutzerdaten hält. |
| `sessionControl` | — | strukturiert:<br>`sessionLockEnabled` Session-Sperre nach Inaktivität<br>`remoteTerminationEnabled` Remote-Session-Terminierung<br>`maxConcurrentSessions` Max. gleichzeitige Sessions (0 = unbegrenzt) | Berechnung (evidence-rules) |  |
| `updateMechanism` | Update-Mechanismus | `none` Kein Update geplant<br>`manual_local` Manuell (lokal, physischer Zugriff)<br>`signed_local` Signiertes Paket (lokal)<br>`signed_ota` Signiertes OTA<br>`vendor_only` Nur herstellerverwaltet<br>`mdm_managed` MDM-verwaltet<br>`ci_cd` Automatisiertes CI/CD-Deployment | Berechnung (stride-modifier, threat-catalog-service) |  |
| `nonRepudiation` | Nicht-Abstreitbarkeit | `none` Keine<br>`audit_log` Audit-Log mit Benutzeridentität<br>`digital_signature` Digitale Signatur von Aktionen<br>`hardware_backed` Hardware-gesichert (HSM / TPM) | Berechnung (evidence-rules, en50742-a-rules) |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `owner` | Verantwortlicher | Text | Dokumentation |  |
| `notes` | Notizen | Text | Dokumentation |  |

## Multiprocess

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `noChildPage` | — | ja / nein | Berechnung (child-pages-orchestrator) |  |
| `systemClass` | Systemklasse | `embedded_controller` Eingebetteter Controller (SPS, CNC, Roboter, ECU)<br>`scada_hmi` SCADA / HMI / DCS<br>`backend_application` Backend-Anwendung / Server<br>`gateway` Gateway / Edge-Gerät<br>`mobile_device` Mobiles / tragbares Gerät<br>`cloud_platform` Cloud-Plattform / -Dienst<br>`workstation` Arbeitsstation / Engineering-PC<br>`safety_system` Safety-System (SIS, Safety-SPS) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `operatingSystem` | Betriebssystem | `none` Bare-Metal (kein OS)<br>`custom` Proprietäres / benutzerdefiniertes OS<br>`rtos` RTOS (FreeRTOS, Zephyr, VxWorks ...)<br>`linux_hardened` Linux (gehärtet)<br>`linux_standard` Linux (Standard)<br>`windows_hardened` Windows (gehärtet / LTSC)<br>`windows_standard` Windows (Standard)<br>`ios` iOS<br>`android` Android<br>`cloud_managed` | Dokumentation |  |
| `certificationLevel` | Zertifizierungsniveau | `none` Keine<br>`iec62443_sl1` IEC 62443 SL 1<br>`iec62443_sl2` IEC 62443 SL 2<br>`iec62443_sl3` IEC 62443 SL 3<br>`sil1` SIL 1 (IEC 61508)<br>`sil2` SIL 2 (IEC 61508)<br>`sil3` SIL 3 (IEC 61508)<br>`iso21434` ISO 21434<br>`fips140_2` FIPS 140-2<br>`cc_eal2` Common Criteria EAL 2+<br>`cc_eal4` Common Criteria EAL 4+ | Dokumentation |  |
| `updateMechanism` | Update-Mechanismus | `none` Kein Update geplant<br>`manual_local` Manuell (lokal, physischer Zugriff)<br>`signed_local` Signiertes Paket (lokal)<br>`signed_ota` Signiertes OTA<br>`vendor_only` Nur herstellerverwaltet<br>`mdm_managed` MDM-verwaltet<br>`ci_cd` Automatisiertes CI/CD-Deployment | Berechnung (stride-modifier, threat-catalog-service) |  |
| `sessionControl` | — | strukturiert:<br>`sessionLockEnabled` Session-Sperre nach Inaktivität<br>`remoteTerminationEnabled` Remote-Session-Terminierung<br>`maxConcurrentSessions` Max. gleichzeitige Sessions (0 = unbegrenzt) | Berechnung (evidence-rules) |  |
| `boundaryAuthentication` | Grenzauthentifizierung | `not_specified`<br>`oauth` OAuth 2.0<br>`certificate` Zertifikat (PKI)<br>`apikey` API-Key<br>`mtls` Mutual TLS (mTLS)<br>`none` Keine<br>`password` Passwort<br>`mfa` Multi-Faktor (MFA)<br>`hardware_token` Hardware-Token | Berechnung (threat-catalog-service, evidence-rules) |  |
| `tlsTermination` | Sicherer Kanal (Endpunkt) | mehrere aus: `none` Keiner<br>`server` TLS (Server)<br>`mutual` Gegenseitiges TLS (mTLS)<br>`vpn` VPN / IPsec<br>`ssh` SSH<br>`application` Anwendungsebene (z. B. OPC UA Secure Channel)<br>`custom` Anderes Verfahren | Berechnung (endpoint-protection-validator, evidence-rules) |  |
| `authorizationModel` | Autorisierungsmodell | `not_specified`<br>`none` Keine<br>`rbac` RBAC (rollenbasiert)<br>`abac` ABAC (attributbasiert)<br>`acl` ACL (Zugriffskontrollliste)<br>`capability_based` Fähigkeitsbasiert | Berechnung (mitigations-denial.json) |  |
| `exposedToInternet` | Im Internet exponiert | ja / nein | Berechnung (evidence-rules) |  |
| `remoteAccessEnabled` | Fernzugriff aktiviert | ja / nein | Berechnung (evidence-rules) |  |
| `airGapped` | Air-Gapped | ja / nein | Berechnung (stride-modifier, evidence-rules) |  |
| `multiTenant` | Mandantenfähig | ja / nein | Berechnung (stride-modifier) |  |
| `safetyRelevant` | Safety-relevantes System | ja / nein | Berechnung (stride-modifier) |  |
| `safetyRationale` | Safety-Begründung | Text | Dokumentation |  |
| `internalComponents` | Interne Komponenten | Text | Dokumentation |  |
| `securitySummary` | Sicherheitszusammenfassung | Text | Dokumentation |  |
| `malwareProtection` | Malware-Schutz | mehrere aus: `none` Keiner<br>`custom` Benutzerdefiniert<br>`av_software` Antivirus / EDR-Software<br>`application_whitelist` Applikations-Whitelist<br>`code_signing` Code Signing (nur signierte Binaries)<br>`nx_dep` NX / DEP (Hardware-Ausführungsschutz)<br>`sandbox` Sandbox / Container-Isolation | Berechnung (evidence-rules) |  |
| `accountManagement` | Account-Verwaltung | `custom` Benutzerdefiniert<br>`local_only` Nur lokale Accounts<br>`ldap` LDAP-Verzeichnis<br>`active_directory` Active Directory<br>`radius` RADIUS<br>`iam` Cloud IAM | Berechnung (threat-catalog-service) |  |
| `authenticatorStorage` | Authenticator-Speicherung | `none` Keiner — speichert keinen Authenticator (prüft z. B. anderswo ausgestellte Tokens)<br>`custom` Benutzerdefiniert<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element<br>`hsm` Hardware Security Module<br>`system_software` System-Software (extrahierbar) | Berechnung (threat-catalog-service) |  |
| `userAccounts` | Benutzerkonten | strukturiert | Berechnung (evidence-rules) | Wie sich Menschen an diesem Element anmelden: jede Person mit einem eigenen Konto, ein Login pro Rolle (z. B. Bediener, Wartung, Admin — bei Industriegeräten üblich) oder ein gemeinsamer Login für alle. IEC 62443-4-2 CR 1.1 lässt rollen- oder gruppenbasierte Logins zu; CR 1.1 RE(1) (SL 2) verlangt die eindeutige Identifikation jedes menschlichen Benutzers. |
| `passwordStrength` | Regeln zur Passwortstärke | strukturiert | Berechnung (credential-exposure, evidence-rules) | Die Regeln für Passwörter, die hier geprüft werden: keine, im Produkt fest vorgegeben oder eine vom Betreiber konfigurierbare Richtlinie (Mindestlänge, Zeichenklassen). IEC 62443-4-2 CR 1.7 verlangt eine konfigurierbare Stärke. |
| `passwordLifetime` | Begrenzung der Passwort-Gültigkeit | strukturiert | Berechnung (evidence-rules) | Für welche Konten die Gültigkeitsdauer eines Passworts und die Wiederverwendung alter Passwörter begrenzt sind. Angeboten werden nur die Kontenarten, die sich hier mit Passwort anmelden. IEC 62443-4-2:2019 CR 1.7 RE(1) (menschliche Benutzer, Dauer und Wiederverwendung) und RE(2) (alle Benutzer); in der CRA-Ausgabe gilt RE(2) für Software-Prozesse und Geräte. |
| `roleMapping` | Rollen-Berechtigungen | strukturiert | Berechnung (evidence-rules) | Bei rollenbasierter Autorisierung: Kann eine berechtigte Rolle (z. B. der Administrator) festlegen und ändern, welche Rechte jede Rolle hat, oder sind Rollen und Rechte im Produkt fest vorgegeben? IEC 62443-4-2 CR 2.1 RE(2) (SL 2) verlangt die konfigurierbare Zuordnung. |
| `defaultCredentials` | Erstmalige Authentisierungsmerkmale | strukturiert | Berechnung (credential-exposure, evidence-rules) | Wie die ersten Passwörter, PINs oder Schlüssel entstehen: keine vorinstalliert (bei der Inbetriebnahme gesetzt), eindeutig pro Gerät (zufällig, nicht aus Seriennummer oder MAC abgeleitet), ein Standardwert, dessen Änderung beim ersten Gebrauch erzwungen wird, oder ein Standardwert, der auf allen Geräten gleich ist. IEC 62443-4-2 CR 1.5 a / b; ETSI EN 303 645 5.1-1 und EN 18031 AUM-5 lassen universelle Standardwerte nicht zu. |
| `authenticatorChangeable` | Authentisierungsmerkmale änderbar | strukturiert | Berechnung (credential-exposure, evidence-rules) | Lassen sich Passwörter, PINs oder Schlüssel im Betrieb ändern und erneuern? IEC 62443-4-2 CR 1.5 c; ETSI EN 303 645 5.1-4. |
| `loginLockout` | Nach fehlgeschlagenen Logins | strukturiert | Berechnung (credential-exposure, evidence-rules) | Was dieses Element nach aufeinanderfolgenden fehlgeschlagenen Anmeldeversuchen tut: nichts, eine Verzögerung bzw. Ratenbegrenzung, eine Sperre für eine Zeit oder eine Sperre bis zur Freigabe durch einen Administrator. Es zählt die Versuche, weil es die Anmeldung prüft — ein Port sieht keine Logins. IEC 62443-4-2 CR 1.11 verlangt Grenze und Sperre; ETSI EN 303 645 5.1-5 und EN 18031 AUM-6 akzeptieren auch eine Verzögerung. |
| `updateDelivery` | Update-Auslieferung | strukturiert | Berechnung (update-key-exposure, evidence-rules) | Wie Updates zum Element kommen: nur manuell, Benachrichtigung über ein verfügbares Update, Installation auf Anforderung oder nach Zeitplan, oder automatisch. EN IEC 62443-4-2/prAA CR 3.10 RE(2) akzeptiert jede der letzten drei. Ein Mechanismus mit physischem Zugriff bietet nur manuell oder Benachrichtigung an. |
| `updateEncryption` | Update-Paket verschlüsselt | strukturiert | Berechnung (endpoint-protection-validator, update-key-exposure, evidence-rules) | Ob das Update-Paket verschlüsselt ist, nicht nur signiert. Die Signatur belegt Herkunft und Unversehrtheit; die Verschlüsselung schützt die Firmware und was sie enthält (Schlüssel, Konfiguration) vor dem Auslesen. Pro Gerät: jedes Gerät entschlüsselt mit eigenem Schlüssel. |
| `keyRenewal` | Schlüssel-/Zertifikatserneuerung | strukturiert | Berechnung (endpoint-protection-validator, update-key-exposure, evidence-rules) | Wie die Schlüssel und Zertifikate des Elements erneuert werden (EN 18031 CCK, IEC 62443-4-2 CR 1.8, 4.3). Neue Schlüssel dürfen nicht im Klartext übertragen werden: „unverschlüsselt“ meldet der DFD. |
| `certificateIssuer` | Zertifikatsaussteller | strukturiert | Berechnung (evidence-rules, endpoint-protection-validator) | Wer die Zertifikate des Elements ausstellt (IEC 62443-4-2 CR 1.8, 1.9; EN 18031 CCK). Ein selbstsigniertes Zertifikat ist zulässig, wenn es allen Gegenstellen, die es prüfen, verteilt ist und nur aus deren Vertrauensliste anerkannt wird. |
| `certificateRevocation` | Prüfung auf Zertifikatswiderruf | strukturiert | Berechnung (evidence-rules, endpoint-protection-validator) | Wie ein widerrufenes Zertifikat erkannt wird (IEC 62443-4-2 CR 1.8, 1.9). Eine kurze Gültigkeitsdauer gleicht aus, wo der Widerruf nicht geprüft werden kann. „Keine“ lässt den Widerrufspunkt von CR 1.8 und CR 1.9 scheitern. |
| `updateDefaults` | Einstellungen automatischer Updates | Liste von Texten | Dokumentation | Wie automatische Updates bei Auslieferung eingestellt sind: standardmässig eingeschaltet, der Benutzer kann sie abschalten, der Benutzer kann sie aufschieben. CRA Anhang I (2)(c), ETSI EN 303 645 5.3-6. |
| `secureByDefault` | Secure by Default | strukturiert | Berechnung (evidence-rules) | Wird die Komponente mit ihren sicheren Standardeinstellungen für Netzwerk und Sicherheit ausgeliefert und lässt sie sich darauf konfigurieren? IEC 62443-4-2 CR 7.6 a). Gefragt am Element, das für die Komponente steht: ein Multiprocess oder der bewertete Process. |
| `securityConfigReporting` | Bericht der Sicherheitseinstellungen | strukturiert | Berechnung (evidence-rules) | Lassen sich die aktuellen Netzwerk- und Sicherheitseinstellungen auslesen: nein, über eine Schnittstelle (z. B. eine Konfigurationsseite) oder als maschinenlesbarer Bericht? IEC 62443-4-2 CR 7.6 b) und RE(1). |
| `userDataDeletion` | Löschen von Benutzerdaten | strukturiert | Berechnung (evidence-rules) | Wie die Daten des Benutzers (personenbezogene Daten, Benutzerkonfiguration, Passwörter und Schlüssel) die Komponente verlassen: gar nicht, über eine Löschfunktion für den Benutzer, über ein Zurücksetzen in den Lieferzustand (Factory Reset) oder beides. ETSI EN 303 645 5.11-1, CRA Anhang I (2)(m), EN IEC 62443-4-2/prAA CR 7.9 (Reset). Welcher Speicher wie gelöscht wird, steht beim Datenspeicher (Löschmechanismus). Die Löschfunktion wird nur angeboten, wo ein Datenspeicher Benutzerdaten hält. |
| `innerInputValidation` | Eingabevalidierung | strukturiert | Berechnung (evaluate-matrix) | Die schwächste Eingabevalidierung der Prozesse, die diese Black Box enthält (z. B. die Firmware eines Zulieferer-Moduls). IEC 62443-4-2 CR 3.5. Leer lassen, wenn die Software nicht bekannt ist — die Zeile bleibt offen für eine Aussage oder den Nachweis des Herstellers. |
| `innerErrorHandling` | Fehlerbehandlung | strukturiert | Berechnung (evaluate-matrix) | Wie die enthaltenen Prozesse Fehler melden — der schwächste Fall. CR 3.7 verlangt, dass Fehlermeldungen einem Angreifer nichts Verwertbares verraten. |
| `innerFailSafeOutputState` | Ausgangszustand bei Fehler | strukturiert | Berechnung (evaluate-matrix) | Der Zustand, den die Ausgänge der enthaltenen Prozesse bei einem Fehler oder einer Sicherheitsverletzung annehmen. CR 3.6 (deterministische Ausgänge). |
| `innerDataClassification` | Datenklassifizierung | strukturiert | Berechnung (evaluate-matrix) | Die Einstufung der sensibelsten Daten, die die Black Box speichert (Konfiguration, Schlüssel, Rezepte …). Entscheidet, ob CR 4.1 / CR 4.2 für ihre Daten gelten. |
| `innerEncryptionAtRest` | Verschlüsselung gespeicherter Daten | strukturiert | Berechnung (evaluate-matrix) | Wie die gespeicherten Daten innen verschlüsselt sind — der schwächste Fall. CR 4.1 (Daten im Ruhezustand), CR 4.3. |
| `innerIntegrityProtection` | Integritätsschutz gespeicherter Daten | strukturiert | Berechnung (evaluate-matrix) | Wie gespeicherte Daten und Firmware innen gegen Veränderung geschützt sind — der schwächste Fall. CR 3.4, CR 3.4 RE(1) (Signatur). |
| `innerDeletionMechanism` | Löschung gespeicherter Daten | strukturiert | Berechnung (evaluate-matrix) | Wie Daten innen gelöscht werden, wenn sie nicht mehr gebraucht werden oder das Gerät ausser Betrieb geht. CR 4.2, CR 7.9 (Werksreset). |
| `backupMechanism` | Backup-Mechanismus | `none` Keiner<br>`manual_local` Manuelles lokales Backup<br>`automated_local` Automatisiertes lokales Backup<br>`automated_remote` Automatisiertes Remote-Backup<br>`redundant_system` Redundantes System (Hot-Standby)<br>`vendor_managed` Vom Hersteller verwaltet | Berechnung (threat-catalog-service) |  |
| `nonRepudiation` | Nicht-Abstreitbarkeit | `none` Keine<br>`audit_log` Audit-Log mit Benutzeridentität<br>`digital_signature` Digitale Signatur von Aktionen<br>`hardware_backed` Hardware-gesichert (HSM / TPM) | Berechnung (evidence-rules, en50742-a-rules) |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `owner` | Verantwortlicher | Text | Dokumentation |  |
| `notes` | Notizen | Text | Dokumentation |  |

## ExternalEntity

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `entityType` | Entitätstyp | `user` Benutzer (Mensch)<br>`admin_user` Administrator (Mensch)<br>`service` Dienst / API / Cloud<br>`contractor` Auftragnehmer / Servicetechniker<br>`iot` IoT-Gerät (unklassifiziert / gemischt)<br>`scada_hmi` SCADA / HMI / DCS<br>`gateway` Protokoll-Gateway / OPC-UA-Proxy<br>`operator` Bediener / Maschinenführer (OT)<br>`maintenance` Wartungstechniker<br>`device_owner` Geräteeigentümer / Asset-Owner<br>`remote_service` Remote-Dienst / Cloud-Diagnose<br>`historian` Historian / Datenarchiv<br>`update_server` Firmware- / OTA-Update-Server<br>`identity_provider` Identitätsanbieter (IdP / AD / LDAP)<br>`external_system` Externes System (ERP / MES)<br>`bot` Bot / Automatisierter Client / CI-CD<br>`network_device` Netzwerkgerät (Switch / Router / Firewall)<br>`wireless_access_point` WLAN-Zugangspunkt (WLAN / 868 MHz / LoRa)<br>`remote_access` Fernzugang (VPN / Jump Host / Bastion)<br>`controller` Controller (SPS / RTU / ECU)<br>`safety_controller` Safety-Controller (SIS / Safety-SPS)<br>`sensor` Sensor / Sensor-Node<br>`actuator` Aktor (Ventil / Sirene / Relais)<br>`debugger` Debug-Sonde (JTAG / SWD / Lauterbach)<br>`engineering_workstation` Engineering-Arbeitsstation / SPS-Programmiergerät<br>`programming_tool` Programmierwerkzeug (Flash-Programmer / Nadeladapter) | Berechnung (threat-catalog-service, evidence-rules) |  |
| `trustLevel` | Vertrauensniveau | `low` Niedrig (Nicht vertrauenswürdig / öffentlich)<br>`medium` Mittel (Bekannter Partner)<br>`high` Hoch (Verifiziert / intern) | Dokumentation |  |
| `authenticationMethod` | Authentifizierungsmethode | `oauth` OAuth / OIDC<br>`saml` SAML<br>`certificate` Zertifikatbasiert<br>`apikey` API-Key<br>`jwt` Signiertes Token (JWT)<br>`none` Keine (Anonym)<br>`password` Benutzername / Passwort<br>`mfa` Multi-Faktor-Authentifizierung<br>`mutual_tls` Mutual TLS (mTLS) | Dokumentation |  |
| `authorizationScope` | Autorisierungsumfang | Text | Dokumentation |  |
| `ownership` | Eigentümerschaft | `internal` Intern (gleiche Organisation)<br>`external` Extern (Drittanbieter)<br>`partner` Partner / Tochtergesellschaft | Dokumentation |  |
| `threatActor` | Angenommener Bedrohungsakteur | `benign` Gutartig (vertrauenswürdiger Benutzer)<br>`curious` Neugierig (geringe Motivation)<br>`malicious` Bösartig (aktiver Angreifer)<br>`advanced` Advanced Persistent Threat (APT)<br>`insider` Insider (Missbrauch / Fehler)<br>`compromised` Kompromittierte Entität | Dokumentation |  |
| `contractExists` | Vertrag / SLA vorhanden | ja / nein | Dokumentation |  |
| `rateLimited` | Ratenbegrenzt | ja / nein | Berechnung (mitigations-denial.json) |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `owner` | Kontakt / Verantwortlicher | Text | Dokumentation |  |
| `notes` | Weitere Notizen | Text | Dokumentation |  |

## DataStore

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `storedDataTypes` | Gespeicherte Datentypen | mehrere aus: `custom` Benutzerdefiniert<br>`credentials` Zugangsdaten<br>`keys_certificates` Schlüssel & Zertifikate<br>`firmware` Firmware<br>`pii` PII (Personal Data)<br>`safety_params` Safety-Parameter<br>`calibration` Kalibrierdaten<br>`config` Konfiguration<br>`audit_logs` Audit-Protokolle<br>`telemetry` Telemetrie | Berechnung (evidence-rules, en50742-a-rules) |  |
| `dataClassification` | Datenklassifizierung | `internal` Intern<br>`public` Öffentlich<br>`confidential` Vertraulich<br>`restricted` Restricted<br>`secret` Geheim | Berechnung (evidence-rules) |  |
| `encryptionAtRest` | Verschlüsselung im Ruhezustand | `yes` Ja (Algorithmus nicht angegeben)<br>`none` Keine (Klartext)<br>`custom` Benutzerdefinierte Verschlüsselung<br>`aes256` AES-256<br>`tde` TDE (Transparente Datenverschlüsselung)<br>`kms` KMS (Schlüsselverwaltungsdienst) | Berechnung (evidence-rules) |  |
| `accessControlMechanism` | Zugangskontrollmechanismus | `none` Keine — kein Zugangskontrolle durchgesetzt<br>`custom` Benutzerdefiniert / proprietär<br>`process_enforced` Prozessdurchgesetzt (über bewachenden Prozess)<br>`mpu_protected` MPU-geschützt (Speicherschutzeinheit)<br>`os_permissions` OS-Datei- / Blockberechtigungen<br>`crypto_erase` Krypto-Löschung (Verschlüsselung als Zugangskontrolle) | Berechnung (mitigations-denial.json) | Technischer Mechanismus zur Durchsetzung des Zugriffs auf diesen Speicher. Ein DataStore ist passiv — Durchsetzung liegt immer in einem bewachenden Prozess oder Hardware. Ergänzt das Feld Zugangskontrollrichtlinie unten. |
| `accessControl` | Zugangskontrollrichtlinie | Text | Dokumentation | Richtlinienbeschreibung: welche Prozesse oder Akteure haben Lese-/Schreibzugriff und unter welchen Bedingungen. Ergänzt den Zugangskontrollmechanismus (das Wie) mit dem Wer und Wann. |
| `integrityProtection` | Integrity Protection (Checksums, Signatures) | `none` Keine — kein Integritätsschutz<br>`custom` Benutzerdefiniert / proprietär<br>`crc` CRC — erkennt Übertragungsfehler, NICHT gezielte Manipulation<br>`hash` Hash (SHA-256) — erkennt Änderungen, kein Schlüssel erforderlich<br>`hmac` HMAC — Schlüssel-Hash, manipulationsresistent<br>`signature` Digitale Signatur — asymmetrisch, stärkste Garantie | Berechnung (mitigations-repudiation.json) | Wie wird die Integrität gespeicherter Daten geschützt? CRC ist NICHT kryptographisch — ein Angreifer kann es nach der Manipulation neu berechnen. Nur HMAC und Signatur bieten Manipulationsresistenz. |
| `backupEnabled` | Backup- & Aufbewahrungsrichtlinie vorhanden | ja / nein | Berechnung (evidence-rules) |  |
| `cryptoStandard` | Kryptographischer Standard | `custom` Benutzerdefiniert / Regional<br>`not_assessed` Nicht bewertet<br>`nist_approved` NIST-zugelassen (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3 | Berechnung (threat-catalog-service) |  |
| `deletionMechanism` | Löschmechanismus | `none` Keine<br>`custom` Benutzerdefiniert<br>`crypto_erase` Krypto-Löschung (Schlüssellöschung)<br>`overwrite` Überschreiben (Nullen / Zufallsdaten)<br>`factory_reset` Werksreset<br>`physical` Physische Zerstörung<br>`retention_period` Automatische Aufbewahrungsfrist | Berechnung (evidence-rules) |  |
| `deletionPolicy` | Löschmechanismus | Text | Dokumentation | Technischer Mechanismus zur sicheren Datenlöschung. Hinweis: Überschreiben auf Flash ist aufgrund von Wear-Leveling unzuverlässig — crypto_erase bevorzugen wenn encryptionAtRest gesetzt. Ergänzt das Feld Löschrichtlinie unten. |
| `technology` | Technologie | `database` Datenbank (SQL/NoSQL)<br>`filesystem` Dateisystem<br>`cloud` Cloud-Speicher (S3, Blob)<br>`cache` Cache (Redis, Memcached)<br>`queue` Nachrichtenwarteschlange<br>`blockchain` Blockchain<br>`flash` Flash-Speicher<br>`eeprom` EEPROM<br>`nvram` NVRAM<br>`shared_memory` Shared Memory (DPRAM, Mailbox, SRAM)<br>`mmio_register` Memory-Mapped Register (MMIO) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `accessModel` | Zugriffsmodell | `direct_access` Direkter Zugriff (passiver Speicher)<br>`communication` Kommunikation (aktiver Service) | Berechnung (threat-catalog-service) | Wie wird dieser Store zugegriffen? Direkter Zugriff = passiver Speicher ohne antwortenden Akteur (read/write). Kommunikation = aktiver Service, der auf Requests antwortet (pull). Standardmässig aus der Technologie abgeleitet; mit Begründung überschreibbar. |
| `accessModelSource` | Quelle Zugriffsmodell | `derived` Aus Technologie abgeleitet<br>`manual` Manuell gesetzt | offen |  |
| `accessModelRationale` | Begründung Zugriffsmodell | Text | Dokumentation | Erforderlich, wenn accessModel vom Technologie-Default abweicht (IEC-62443-4-1-Audit-Trail). Beispiel: In-Process-SQLite-Datei als database getaggt → direct_access. |
| `multiTenant` | Mandantenfähig (von mehreren Kunden geteilt) | ja / nein | Berechnung (stride-modifier) |  |
| `containsSafetyRelevantData` | Enthält Safety-relevante Konfigurationsdaten (EN 50742) | ja / nein | Berechnung (stride-modifier) |  |
| `auditRecordRetention` | Audit-Aufzeichnungen aufbewahrt | strukturiert | Berechnung (en50742-a-rules, en50742-b-rules) | Wie lange die Audit-Aufzeichnungen dieses Speichers aufbewahrt werden. EN 50742 verlangt mindestens fünf Jahre: 8.5 (Approach B, die auditierbaren Ereignisse von CR 2.8 für die Sicherheitsfunktionen) und 7.3.4 (Approach A, der letzte Eingriff je Art). Nur bei Speichern mit Audit-Logs sichtbar. |
| `safetyRationale` | Safety-Begründung | Text | Dokumentation |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `owner` | Verantwortlicher | Text | Dokumentation |  |
| `notes` | Notizen | Text | Dokumentation |  |

## DataFlow

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `protocol` | Protokoll | `custom` Benutzerdefiniert / Sonstiges<br>`websocket` WebSocket<br>`database` Database<br>`http` HTTP<br>`https` HTTPS<br>`grpc` gRPC<br>`mqtt` MQTT<br>`amqp` AMQP<br>`file` File<br>`in_process_call` In-Process-Aufruf<br>`can` CAN Bus<br>`lin` LIN Bus<br>`modbus_rtu` Modbus RTU / ASCII (RS-232/RS-485)<br>`modbus_tcp` Modbus/TCP (Port 502)<br>`modbus_sec` Modbus/TCP Security (Port 802, TLS)<br>`uart` UART<br>`spi` SPI<br>`i2c` I2C<br>`profibus` Profibus (DP/PA)<br>`foundation_fieldbus` Foundation Fieldbus (H1/H2)<br>`dnp3` DNP3<br>`controlnet` ControlNet<br>`devicenet` DeviceNet<br>`ethernet_ip` EtherNet/IP<br>`profinet` PROFINET<br>`hart` HART<br>`lontalk` LonTalk / LonWorks<br>`bacnet` BACnet (MS/TP)<br>`bacnet_ip` BACnet/IP<br>`hart_ip` HART-IP<br>`opc_da` OPC DA / AE / HDA (legacy)<br>`canopen` CANopen (CiA 301)<br>`s7comm` Siemens S7 (S7comm)<br>`iec61850` IEC 61850 (MMS / GOOSE / SV)<br>`opc_ua` OPC UA<br>`wireless_hart` WirelessHART (IEC 62591)<br>`isa100` ISA 100.11a<br>`zigbee` ZigBee (IEEE 802.15.4)<br>`bluetooth` Bluetooth (Classic/BLE)<br>`digital_io` Digital I/O<br>`dry_contact` Dry Contact / Relay<br>`relay_output` Relay Output<br>`analog_voltage` Analog Voltage (0–10V)<br>`analog_current` Analog Current (4–20mA)<br>`pulse` Pulse / Frequency Signal<br>`pwm` PWM Signal<br>`human_input` Bedieneingabe | Berechnung (threat-catalog-service) |  |
| `frequency` | Häufigkeit | `batch` Batch<br>`continuous` Kontinuierlich / Echtzeit<br>`periodic` Periodisch (geplant)<br>`ondemand` Auf Anfrage<br>`event_based` Ereignisbasiert | Dokumentation |  |
| `messageType` | Nachrichtentyp | `custom` Benutzerdefiniert<br>`credentials` Zugangsdaten<br>`firmware` Firmware<br>`pii` Personenbezogene Daten (PII)<br>`config` Konfiguration<br>`telemetry` Telemetrie<br>`measurement` Messwert<br>`command` Befehl<br>`status` Status<br>`alarm_event` Alarm / Ereignis<br>`log_audit` Log / Audit | Dokumentation |  |
| `dataClassification` | Datenklassifizierung | `internal` Intern<br>`public` Öffentlich<br>`confidential` Vertraulich<br>`secret` Geheim | Berechnung (evidence-rules) |  |
| `dataTypeNotes` | Datentyp-Notizen | Text | Dokumentation |  |
| `accessMode` | Zugriffsart | `read_only` Nur lesend<br>`read_write` Lesen / Schreiben<br>`write_only` Nur schreibend | Berechnung (threat-catalog-service) | Lesen / Schreiben: der Empfänger nimmt Schreibbefehle an — die Bedrohung durch unberechtigtes Schreiben bei Feldprotokollen. Nur lesend und nur schreibend lassen die Bedrohung durch Nachrichtenmanipulation des Protokolls. |
| `dataMinimization` | Datenminimierung | `none` Keine — alle Datenpunkte offen<br>`filtered` Gefiltert (Allowlist)<br>`aggregated_only` Nur aggregiert / anonymisiert | offen | Nur die Daten, die der Empfänger braucht, verlassen das System (CRA Anhang I (2)(g), DSGVO Datenminimierung). |
| `volume` | Grösse / Volumen | Text | offen |  |
| `encryptionInTransit` | Verschlüsselung während Übertragung | `mtls` mTLS (Mutual TLS)<br>`none` Keine (Klartext)<br>`vpn` VPN / IPSec<br>`ssh` SSH<br>`application` Anwendungsebene (z. B. OPC UA Secure Channel)<br>`custom` Benutzerdefinierte Verschlüsselung<br>`tls` TLS | Berechnung (threat-catalog-service) |  |
| `integrityProtection` | Integritätsschutz | `none` Keine — kein Integritätsschutz<br>`custom` Benutzerdefiniert / proprietär<br>`crc` CRC — erkennt Fehler, NICHT gezielte Manipulation<br>`hash` Hash (SHA-256) — erkennt Änderungen, kein Schlüssel<br>`hmac` HMAC — Schlüssel-Hash, manipulationsresistent<br>`signature` Digitale Signatur — asymmetrisch, stärkste Garantie<br>`aead` AEAD — authentifizierte Verschlüsselung, manipulationssicher | Berechnung (mitigations-repudiation.json) | Wie wird die Integrität der Daten während der Übertragung geschützt? Modbus RTU CRC = 'crc' — vorhanden aber NICHT kryptographisch. Nur HMAC und Signatur schützen vor gezielter MITM-Manipulation. |
| `endpointAuthentication` | Endpunkt-Authentifizierung | `oauth` OAuth 2.0<br>`certificate` Zertifikat (X.509 / PKI)<br>`apikey` API-Key<br>`none` Keine<br>`password` Passwort (Benutzername + Passwort)<br>`mfa` Multi-Faktor-Authentifizierung (MFA)<br>`mutual_tls` Mutual TLS (mTLS)<br>`pairing` Pairing<br>`symmetric_key` Symmetrischer Schlüssel (gemeinsames Geheimnis)<br>`token` Token (Chipkarte / Hardware-Token)<br>`biometric` Biometrisch (Fingerabdruck / Gesichtserkennung) | Berechnung (evidence-rules) |  |
| `exposureLevel` | Expositionsniveau | `EL0` Intern<br>`EL1` Physisch<br>`EL2` Lokal<br>`EL3` Angrenzend<br>`EL4` Öffentlich | Berechnung (stride-modifier, evidence-rules) |  |
| `exposureLevelSource` | — | `derived`<br>`manual` | Berechnung (dfd-graph-builder) |  |
| `exposureLevelRationale` | Begründung der Überschreibung | Text | offen |  |
| `location` | Physisches Medium / Routing | `custom` Benutzerdefiniertes / proprietäres Medium<br>`on_chip` Auf dem Chip (interner Bus / Register)<br>`on_board` Leiterplatten-Leiterbahn (gleiche Platine)<br>`in_enclosure` Kabel im Gehäuse (versiegeltes Gehäuse)<br>`field_cable` Feldkabel (M12, DIN-Schiene, Kabelkanal)<br>`local_network` Lokales Kabelnetzwerk (OT / LAN-Segment)<br>`enterprise_network` Unternehmensnetzwerk (OT-IT-Grenze)<br>`wireless_local` Lokales Drahtlosnetz (WLAN / Bluetooth)<br>`internet` Öffentliches Internet / WAN<br>`in_process` In-Process | Berechnung (threat-catalog-service) | Physisches Medium oder Routing-Pfad dieses Flows. Bestimmt DoS-Angriffsvektoren: field_cable → Stecker-ziehen-DoS (Sekunden, kein Werkzeug); wireless_local → HF-Störsender / 802.11-Deauth-Angriff (kein Netzwerkzugriff nötig). Unterscheidet sich vom Expositionsniveau (Folge) — Ort ist die Ursache. |
| `locationRationale` | Ortsbegründung | Text | Dokumentation | Abweichungen von der Standard-Ort→Expositionsniveau-Zuordnung begründen. IEC 62443-4-1: dokumentierte Begründung für Audit-Nachvollziehbarkeit erforderlich. |
| `medium` | Medium | `physical` Physisch (Reiz, Stellwirkung)<br>`logical` Logisch (Daten, Signal) | Berechnung (dfd-graph-builder, endpoint-protection-validator) |  |
| `couplingMode` | Kopplungsart | `passive_stimulus` Passiver Reiz (Umgebung sendet, Sensor empfängt)<br>`active_reflection` Aktive Reflexion (Radar, LiDAR, Ultraschall)<br>`emission` Emission (Laser, Funksender, Lautsprecher)<br>`actuation` Stellwirkung (Motor, Ventil, Heizung) | offen |  |
| `injectability` | Einkopplung eines Reizes | `none` Nicht möglich<br>`difficult` Schwierig<br>`feasible` Machbar | offen |  |
| `controllability` | Kontrolle der Umgebung | `uncontrolled` Unkontrolliert (jeder kann sie beeinflussen)<br>`partially_controlled` Teilweise kontrolliert<br>`controlled` Kontrolliert (der Betreiber kontrolliert die Umgebung) | offen |  |
| `redundancy` | Redundanz / Fallback | `none` Keine — Einzelpunkt des Versagens<br>`failover` Failover — automatischer Wechsel zum Backup-Pfad<br>`degraded` Degradiert — System läuft mit reduzierter Funktionalität weiter<br>`buffered` Gepuffert — lokaler Puffer überbrückt kurze Unterbrechungen | Berechnung (threat-catalog-service) | Systemverhalten wenn dieser Flow unterbrochen wird. Beeinflusst DoS-Auswirkung: 'none' + field_cable = Kritischer DoS (Stecker ziehen stoppt den Flow, kein Fallback). 'degraded' = Gerät läuft weiter, verliert aber diesen Kommunikationspfad. |
| `physicalPathProtection` | Physischer Pfadschutz | mehrere aus: `none` Keiner<br>`cable_duct` Kabelkanal / -schacht<br>`conduit` Schutzrohr (Metall / Kunststoff)<br>`armored_cable` Panzerung / Mechanischer Schutz<br>`tamper_seal` Manipulationsschutzsiegel an Steckern<br>`locked_cabinet` In abschliessbaren Schränken geführt<br>`buried` Erdverlegt | Berechnung (threat-elimination-filter, threat-catalog-service) |  |
| `safetyFunction` | Safety-Funktion (EN 50742) | `none` Keine<br>`custom` Sonstiges (in Begründung beschreiben)<br>`emergency_stop` Notaus (E-Stop / STO)<br>`safety_gate` Schutztor / Lichtschranke<br>`pressure_relief` Druck- / Temperatursicherheit<br>`limit_switch` Endschalter / Überlaufschutz<br>`fire_gas` Brand- & Gasdetektion<br>`motor_protection` Motorschutzrelais | Berechnung (threat-catalog-service) |  |
| `crossesSafetyBoundary` | — | ja / nein | offen | Dieser Flow überquert eine Safety-Grenze (eine Seite Safety-relevant, die andere nicht). Erhöhte Sorgfalt bei Manipulation und Informationspreisgabe erforderlich. |
| `safetyRationale` | Safety-Begründung | Text | Dokumentation |  |
| `cryptoStandard` | Kryptographischer Standard | `custom` Benutzerdefiniert / Regional<br>`not_assessed` Nicht bewertet<br>`nist_approved` NIST-zugelassen (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3 | Berechnung (threat-catalog-service) |  |
| `assumedTrusted` | — | ja / nein | offen |  |
| `assumedTrustedRationale` | — | Text | offen |  |
| `excludeFromThreatGen` | Von automatischer Bedrohungsgenerierung ausschliessen | ja / nein | Berechnung (stride-modifier, element-generator) |  |
| `excludeFromThreatGenRationale` | Ausschlussbegründung (IEC 62443-4-1-Auditpfad) | Text | Dokumentation |  |
| `refines` | Verfeinert | Text | Berechnung (effective-model, leveled-analysis) |  |
| `abstract` | Abstrakt (Sammelfluss, keine eigenen Bedrohungen) | ja / nein | Berechnung (effective-model, leveled-analysis) |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `notes` | Notizen | Text | Dokumentation |  |

## Interface

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `type` | Schnittstellentyp | `custom` Benutzerdefiniert<br>`can` CAN Bus<br>`lin` LIN-Bus<br>`uart` UART<br>`spi` SPI<br>`i2c` I²C<br>`bluetooth` Bluetooth<br>`pwm` PWM<br>`ethernet` Ethernet<br>`wifi` WLAN<br>`nfc` NFC<br>`fiber` Glasfaser<br>`rs232` RS-232<br>`rs485` RS-485<br>`usb` USB<br>`jtag` JTAG<br>`swd` SWD<br>`swd_swo` SWD + SWO (Trace)<br>`jtag_trace` JTAG + ETM Trace<br>`gpio` GPIO<br>`analog_in` Analogeingang<br>`analog_out` Analogausgang<br>`touchscreen` Touchscreen | Berechnung (threat-catalog-service, stride-modifier) |  |
| `location` | Physischer Ort | `custom` Benutzerdefiniert<br>`on_chip` Auf dem Chip<br>`on_board` Auf der Platine (PCB)<br>`in_enclosure` Im Gehäuse<br>`external_panel` Externes Panel<br>`field_accessible` Feldzugänglich<br>`network_port` Netzwerkanschluss<br>`wireless` Drahtlos<br>`internet_facing` Internetzugewandt | Berechnung (threat-catalog-service) |  |
| `operationalState` | Betriebszustand | `enabled` Aktiviert<br>`enabled_read_only` Aktiviert — Nur Lesen<br>`sw_disabled` Deaktiviert (Software)<br>`hw_disabled` Deaktiviert (Hardware)<br>`permanent_disabled` Dauerhaft deaktiviert | Berechnung (threat-elimination-filter) |  |
| `connectorType` | Anschlusstyp | `custom` Benutzerdefiniert<br>`rj45` RJ45<br>`sfp` SFP / SFP+<br>`m12` M12 (Industrie)<br>`usb_a` USB Type-A<br>`usb_c` USB Type-C<br>`micro_usb` Micro-USB<br>`db9` DB9 (RS-232)<br>`db25` DB25 (RS-232)<br>`terminal` Klemmleiste<br>`swd_10pin` SWD 10-Pin<br>`jtag_20pin` JTAG 20-Pin<br>`gpio_header` GPIO-Header<br>`pcie` PCIe | Berechnung (element-validator) |  |
| `connectionSpeed` | Verbindungsgeschwindigkeit | `low` Niedrig (< 1 Mbps)<br>`medium` Mittel (1–100 Mbps)<br>`high` Hoch (> 100 Mbps) | offen |  |
| `exposureLevel` | Expositionsniveau | `EL0` Intern<br>`EL1` Physisch<br>`EL2` Lokal<br>`EL3` Angrenzend<br>`EL4` Öffentlich | Berechnung (stride-modifier, evidence-rules) |  |
| `exposureLevelSource` | — | `derived`<br>`manual` | Berechnung (dfd-graph-builder) |  |
| `exposureLevelRationale` | Begründung der Überschreibung | Text | offen |  |
| `implementedControls` | — | strukturiert | Berechnung (threat-elimination-filter, threat-catalog-service) |  |
| `safetyRelevant` | Safety-relevante Schnittstelle (EN 50742 — z.B. Programmierport an Safety-SPS) | ja / nein | Berechnung (stride-modifier) |  |
| `safetyRationale` | Safety-Begründung | Text | Dokumentation |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `notes` | Notizen | Text | Dokumentation |  |

## TrustBoundary

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `boundaryId` | — | Text | offen |  |
| `boundaryType` | Grenztyp | `cloud` Cloud-Konto / Mandant<br>`network` Netzwerkgrenze (DMZ, VPC)<br>`privilege` Privilegiengrenze (Benutzer/Admin)<br>`organization` Organisationsgrenze<br>`legal` Gesetzliche / regulatorische Grenze<br>`device` Gerätegrenze<br>`platform` Plattformgrenze (App-Sandbox ↔ Betriebssystem)<br>`peripheral` Peripheriegrenze (MCU ↔ externer Chip)<br>`boot` Boot-Grenze (Bootloader ↔ Anwendung)<br>`debug` Debug-Schnittstellengrenze (SWD/JTAG) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `defaultExposureLevel` | Expositionsniveau | `EL0` Intern<br>`EL1` Physisch<br>`EL2` Lokal<br>`EL3` Angrenzend<br>`EL4` Öffentlich | Berechnung (dfd-graph-builder) |  |
| `securityAssumptions` | Sicherheitsannahmen | Text | Dokumentation |  |
| `assumptionIds` | Annahmen (Item Definition) | Liste von Texten | Berechnung (cited-claims, concept-findings) |  |
| `boundaryControlTypes` | Grenzkontrollen | mehrere aus: `custom` Benutzerdefiniert<br>`firewall` Firewall<br>`ids_ips` IDS / IPS<br>`data_diode` Daten-Diode<br>`vpn_gateway` VPN-Gateway<br>`dmz` DMZ<br>`authentication_gateway` Authentifizierungs-Gateway<br>`os_authentication` Betriebssystem-Authentifizierung (Biometrie/Passcode)<br>`unidirectional_gateway` Unidirektionales Gateway<br>`network_segmentation` Netzwerksegmentierung<br>`jump_host` Jump Host / Bastion | Berechnung (evidence-rules, compliance-report) |  |
| `customBoundaryControls` | Weitere Controls | Text | Dokumentation |  |
| `monitoringEnabled` | Monitoring / Protokollierung aktiviert | ja / nein | Berechnung (evidence-rules) |  |
| `complianceRelevance` | Compliance-Relevanz | Text | Dokumentation |  |
| `defaultDenyPolicy` | Standard-Verkehrsrichtlinie | mehrere aus: `allow_all` Alles erlauben (keine Einschränkung)<br>`deny_all_permit_exception` Alles sperren, Ausnahmen erlauben<br>`island_mode` Island-Mode (vollständige Isolation möglich)<br>`fail_close` Fail-Close (bei Ausfall kein Datenverkehr) | Berechnung (evidence-rules, control-value-semantics) |  |
| `owner` | Verantwortliches Team | Text | Dokumentation |  |
| `notes` | Notizen | Text | Dokumentation |  |
| `safetyZone` | Safety-Zone (EN 50742) | strukturiert | Berechnung (property-visibility) | Diese Trust Boundary ist der sicherheitsbezogene Teil der Maschine (Gelb-Bereich einer Grau/Gelb-Trennung). EN 50742 Approach A und B bewerten die Datenflüsse, die sie kreuzen, und die Interfaces, die diese passieren; deren Risiken bekommen EL, Angreiferfähigkeit und SRSL (A). In EN-50742-Projekten gefragt. |

## ChipBoundary

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `chipType` | Chip-Typ | `hsm` HSM (Hardware-Sicherheitsmodul)<br>`mcu` MCU (Mikrocontroller)<br>`som` SOM (System-on-Module)<br>`fpga` FPGA<br>`se` SE (Sicheres Element)<br>`dsp` DSP (Digitaler Signalprozessor) | Berechnung (stride-modifier, threat-catalog-service) |  |
| `defaultExposureLevel` | Expositionsniveau | `EL0` Intern<br>`EL1` Physisch<br>`EL2` Lokal<br>`EL3` Angrenzend<br>`EL4` Öffentlich | Berechnung (dfd-graph-builder) |  |
| `debugInterfacePresent` | Debug-Schnittstelle | `none` Keine<br>`custom` Benutzerdefiniert<br>`jtag` JTAG<br>`swd` SWD<br>`swd_swo` SWD + SWO (ITM)<br>`jtag_trace` JTAG + Trace Port (ETM) | Berechnung (stride-modifier, evidence-rules) |  |
| `debugInterfaceLocked` | Debug-Schnittstelle in Produktion gesperrt / deaktiviert (Sicherung / OTP) | ja / nein | Berechnung (stride-modifier, evidence-rules, threat-catalog-service) |  |
| `secureBootEnabled` | Secure Boot aktiviert | ja / nein | Berechnung (stride-modifier, evidence-rules) |  |
| `firmwareProtection` | Firmware-Schutz | `none` Keine<br>`rdp_level1` RDP Level 1<br>`rdp_level2` RDP Level 2<br>`locked` Locked<br>`encrypted` Encrypted | Berechnung (stride-modifier, evidence-rules) |  |
| `bitstreamEncryption` | Bitstream-Verschlüsselung aktiviert | ja / nein | Berechnung (stride-modifier) |  |
| `tamperProtection` | Manipulationsschutz | `none` Keine<br>`basic` Basis<br>`active` Aktiv | Berechnung (evidence-rules, implemented-controls-mapper) |  |
| `sideChannelProtection` | Seitenkanal-Schutz | `none` Keiner<br>`basic` Basis<br>`certified` Zertifiziert | Berechnung (implemented-controls-mapper) |  |
| `supplyChainTrust` | Lieferketten-Vertrauen | `verified` Verifiziert<br>`unverified` Nicht verifiziert<br>`unknown` Unbekannt | Berechnung (stride-modifier) |  |
| `authenticatorStorage` | Authenticator-Speicherung | `custom` Benutzerdefiniert<br>`software_only` Software (extrahierbar)<br>`tpm` TPM (Trusted Platform Module)<br>`secure_element` Secure Element (ATECC608 etc.)<br>`hsm` Hardware Security Module | Berechnung (threat-catalog-service) |  |
| `cryptoStandard` | Kryptographischer Standard | `custom` Benutzerdefiniert / Regional<br>`not_assessed` Nicht bewertet<br>`nist_approved` NIST-zugelassen (AES-256, SHA-256+)<br>`fips_140_2` FIPS 140-2<br>`fips_140_3` FIPS 140-3<br>`common_criteria` | Berechnung (threat-catalog-service) |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `safetyRelevant` | Safety-relevante Hardware | ja / nein | Berechnung (stride-modifier) |  |
| `safetyRationale` | Safety-Begründung | Text | offen |  |
| `notes` | Notizen | Text | offen |  |

## PhysicalBoundary

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `boundaryType` | Grenztyp | `custom` Benutzerdefiniert<br>`device_enclosure` Gerätegehäuse<br>`cabinet` Schaltschrank / Schaltanlage<br>`room` Raum<br>`building` Gebäude / Anlage<br>`vehicle` Fahrzeug / Maschine<br>`tamper_zone` Manipulationsschutzzone | Berechnung (stride-modifier, threat-catalog-service) |  |
| `physicalExposureLevel` | — | `PEL0` Unzugänglich<br>`PEL1` Tief intern<br>`PEL2` Intern<br>`PEL3` Oberfläche zugänglich<br>`PEL4` Exponiert | Berechnung (dfd-graph-builder) |  |
| `physicalMobility` | Gerätmobilität | `fixed` Fest — kann nicht entfernt werden<br>`removable` Entfernbar — kann extrahiert werden (DIN-Schiene, Modul)<br>`portable` Tragbar — kann ausser Haus mitgenommen werden<br>`vehicle_mounted` Fahrzeugmontiert — bewegt sich mit Fahrzeug | Berechnung (threat-catalog-service) |  |
| `accessibility` | Zugänglichkeit | `public` Öffentlich — keine Barriere<br>`controlled` Kontrolliert — Schlüssel, Badge oder PIN erforderlich<br>`guarded` Bewacht — bemannt und überwacht<br>`sealed` Versiegelt — nur destruktiver Zugang | Berechnung (threat-catalog-service) |  |
| `tamperProtection` | Manipulationsschutz | `none` Keine<br>`seal` Manipulationsgeschütztes Siegel / Etikett<br>`switch` Manipulationserkennungsschalter<br>`mesh` Aktives Manipulationsnetz<br>`potting` Epoxy-Verguss<br>`active_detection` Aktive Erkennung (Nullsetzen) | Berechnung (evidence-rules) |  |
| `physicalAccessControl` | Physische Zugangskontrolle | `none` Keine<br>`biometric` Biometrisch<br>`key` Mechanischer Schlüssel<br>`badge` Badge (RFID/NFC)<br>`badge_pin` Badge + PIN<br>`guard` Wachpersonal / Personenkontrolle | Berechnung (mitigations-physicalboundary.json) |  |
| `monitoringType` | Physisches Monitoring | `none` Keine<br>`camera` CCTV / IP-Kamera<br>`alarm` Bewegungs- / Türalarm<br>`soc` SOC-verbundener Alarm<br>`guard_patrol` Wachpatrouille<br>`tamper_monitoring` Elektronisches Manipulationsmonitoring | Berechnung (threat-catalog-service) |  |
| `customPhysicalControls` | Weitere physische Controls | Text | Dokumentation |  |
| `debugInterfaceAccessible` | Debug-/Programmierport physisch zugänglich (JTAG, SWD, UART) | ja / nein | Berechnung (threat-catalog-service) |  |
| `removableMediaAccessible` | Wechselmedien physisch zugänglich (USB, SD-Karte) | ja / nein | Berechnung (threat-catalog-service) |  |
| `requiresToolAccess` | Werkzeugzugang zum Öffnen erforderlich (Schraubenzieher, Inbusschlüssel) | ja / nein | Berechnung (mitigations-physicalboundary.json) |  |
| `safetyRelevant` | Schützt Safety-relevante Hardware oder Funktionen | ja / nein | Berechnung (stride-modifier) |  |
| `safetyRationale` | Safety-Begründung | Text | Dokumentation |  |
| `securityControlOwnership` | — | Liste von Texten | Berechnung (use-security-drift, apply-control-suggestion) |  |
| `owner` | Verantwortlicher | Text | Dokumentation |  |
| `notes` | Sicherheitsannahmen / Notizen | Text | Dokumentation |  |

## Sensor

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `measurand` | Messgrösse | `temperature` Temperatur<br>`pressure` Druck<br>`position` Position<br>`velocity` Geschwindigkeit<br>`flow` Durchfluss<br>`optical` Optisch<br>`acoustic` Akustisch<br>`chemical` Chemisch<br>`electrical` Elektrisch<br>`other` Andere<br>`unspecified` Nicht spezifiziert | — |  |
| `transductionPrinciple` | Wandlungsprinzip | `optical` Optisch<br>`other` Andere<br>`unspecified` Nicht spezifiziert<br>`capacitive` Kapazitiv<br>`resistive` Resistiv<br>`piezoelectric` Piezoelektrisch<br>`magnetic` Magnetisch<br>`mems_inertial` MEMS-Inertial<br>`ultrasonic` Ultraschall<br>`electrochemical` Elektrochemisch<br>`thermal` Thermisch | — |  |
| `stimulusDomain` | Stimulus-Domäne | `optical` Optisch<br>`acoustic` Akustisch<br>`chemical` Chemisch<br>`other` Andere<br>`magnetic` Magnetisch<br>`thermal` Thermisch<br>`rf` RF<br>`electric_field` Elektrisches Feld<br>`mechanical` Mechanisch | — |  |
| `sensingExposure` | Sensing-Exposition | `shielded` Abgeschirmt<br>`partially_exposed` Teilweise exponiert<br>`exposed` Exponiert | — |  |
| `signalAuthentication` | Signal-Authentisierung | `none` Keine<br>`plausibility_only` Nur Plausibilität<br>`source_authenticated` Quellen-authentisiert<br>`cryptographic` Kryptografisch | — |  |
| `plausibilityCheck` | Plausibilisierung | `none` Keine<br>`range` Bereich<br>`range_rate` Bereich + Änderungsrate<br>`model_based` Modellbasiert | — |  |
| `redundancy` | Redundanz | `none` Keine<br>`homogeneous` Homogen<br>`diverse` Divers | — |  |
| `lossDetection` | Ausfallerkennung | `none` Keine<br>`detected_degraded` Erkannt (degradiert)<br>`detected_failsafe` Erkannt (Fail-Safe) | — |  |
| `safetyRelevant` | Safety-relevant | ja / nein | — |  |
| `safetyRationale` | Safety-Begründung | Text | — |  |
| `safetyClassification` | Safety-Klassifizierung | `unassessed` Nicht bewertet<br>`minor` Gering<br>`major` Erheblich<br>`severe` Schwer<br>`catastrophic` Katastrophal | — |  |
| `description` | Beschreibung | Text | — |  |
| `type` | Gerätetyp | Text | — |  |
| `location` | Position | `internal` Intern<br>`external` Extern<br>`boundary_spanning` Grenzüberspannend | — |  |
| `locationProvenance` | — | `derived`<br>`override` | — |  |
| `physicalExposureLevel` | — | `PEL0` Unzugänglich<br>`PEL1` Tief intern<br>`PEL2` Intern<br>`PEL3` Oberfläche zugänglich<br>`PEL4` Exponiert | — |  |
| `secondaryChannelCapabilities` | Sekundärkanäle | mehrere aus: `calibration` Kalibrierung<br>`config` Konfiguration<br>`diagnostics` Diagnose<br>`firmware_update` Firmware-Update<br>`health_status` Zustandsmeldung | — |  |
| `securityControlOwnership` | — | Liste von Texten | — |  |
| `owner` | Verantwortlich | Text | — |  |
| `notes` | Notizen | Text | — |  |

## Actuator

| Feld | Bezeichnung | Werte | Wirkung | Hilfe |
|---|---|---|---|---|
| `actuatorClass` | Aktuator-Klasse | `emission` Emission<br>`flow` Fluss<br>`other` Andere<br>`unspecified` Nicht spezifiziert<br>`thermal` Thermisch<br>`motion` Bewegung<br>`power_switching` Leistungsschaltung<br>`dispensing` Dosierung<br>`signaling` Signalisierung | — |  |
| `energyDomain` | Energiedomäne | `electrical` Elektrisch<br>`other` Andere<br>`unspecified` Nicht spezifiziert<br>`thermal` Thermisch<br>`mechanical` Mechanisch<br>`hydraulic` Hydraulisch<br>`pneumatic` Pneumatisch | — |  |
| `hazardPotential` | Gefährdungspotenzial | `low` Niedrig<br>`medium` Mittel<br>`high` Hoch<br>`unassessed` Nicht bewertet<br>`catastrophic` Katastrophal<br>`informational` Informativ | — |  |
| `commandAuthentication` | Kommando-Authentisierung | `none` Keine<br>`source_authenticated` Quellen-authentisiert<br>`cryptographic` Kryptografisch<br>`integrity_checked` Integritätsgeprüft | — |  |
| `safeState` | Sicherer Zustand | `none_defined` Nicht definiert<br>`de_energize_to_safe` Stromlos = sicher<br>`energize_to_safe` Bestromt = sicher<br>`hold_last` Letzten Wert halten | — |  |
| `failBehavior` | Fehlerverhalten | `unassessed` Nicht bewertet<br>`fail_dangerous` Fail-Dangerous<br>`fail_safe` Fail-Safe<br>`fail_operational` Fail-Operational | — |  |
| `feedbackVerification` | Rückmeldungs-Verifikation | `none` Keine<br>`closed_loop_shared` Regelkreis (geteilt)<br>`closed_loop_independent` Regelkreis (unabhängig) | — |  |
| `hardwareInterlock` | Hardware-Verriegelung | `none` Keine<br>`sw_bypassable` SW-umgehbar<br>`independent` Unabhängig | — |  |
| `safetyRelevant` | Safety-relevant | ja / nein | — |  |
| `safetyRationale` | Safety-Begründung | Text | — |  |
| `safetyClassification` | Safety-Klassifizierung | `unassessed` Nicht bewertet<br>`minor` Gering<br>`major` Erheblich<br>`severe` Schwer<br>`catastrophic` Katastrophal | — |  |
| `description` | Beschreibung | Text | — |  |
| `type` | Gerätetyp | Text | — |  |
| `location` | Position | `internal` Intern<br>`external` Extern<br>`boundary_spanning` Grenzüberspannend | — |  |
| `locationProvenance` | — | `derived`<br>`override` | — |  |
| `physicalExposureLevel` | — | `PEL0` Unzugänglich<br>`PEL1` Tief intern<br>`PEL2` Intern<br>`PEL3` Oberfläche zugänglich<br>`PEL4` Exponiert | — |  |
| `secondaryChannelCapabilities` | Sekundärkanäle | mehrere aus: `calibration` Kalibrierung<br>`config` Konfiguration<br>`diagnostics` Diagnose<br>`firmware_update` Firmware-Update<br>`health_status` Zustandsmeldung | — |  |
| `securityControlOwnership` | — | Liste von Texten | — |  |
| `owner` | Verantwortlich | Text | — |  |
| `notes` | Notizen | Text | — |  |
