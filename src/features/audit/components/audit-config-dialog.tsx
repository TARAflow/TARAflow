// ==================== AUDIT CONFIG DIALOG ====================
// Git configuration dialog
// Features:
// - Git provider selection
// - Remote URL configuration
// - Author information
// - Authentication (PAT/SSH)
// - Commit signing configuration (SSH/GPG)
// - Authorized signers / maintainers
// - Custom round names
// - Audit protection status

import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ReasonSettingsSection } from "./reason-settings-section";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  FormLabel,
  Select,
  MenuItem,
  Box,
  Typography,
  Divider,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Chip,
  Checkbox,
  Alert,
  RadioGroup,
  FormControlLabel,
  Radio,
  Switch,
  Link,
} from "@mui/material";
import {
  Save as SaveIcon,
  Cancel as CancelIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from "@mui/icons-material";

import { useAuditSigners, type SignerGit } from "../hooks/useAuditSigners";
import { useSshKeyCheck } from "../hooks/useSshKeyCheck";
import { maintainers } from "../services/audit-signer-manifest";
import type { AuditProtection } from "../hooks/useAuditProtection";
import { AuditProtectionPanel } from "./audit-protection-panel";

import type {
  AuditConfig,
  GitProvider,
  AuthMethod,
  RoundName,
  SigningFormat,
} from "../models/audit-types";

import {
  GIT_PROVIDERS,
  DEFAULT_ROUND_NAMES,
  roundDisplayLabel,
  normalizeAuditConfig,
} from "../models/audit-types";

import {
  readGitDerivedInfo,
  deriveAuditConfigFromGit,
  gitSigningKeyFor,
  type GitConfigReader,
  type GitDerivedInfo,
} from "../services/derive-audit-config";

// ==================== PROPS ====================

interface AuditConfigDialogProps {
  open: boolean;
  config: AuditConfig;
  onSave: (config: AuditConfig) => Promise<void>;
  onClose: () => void;
  onSaveCredential?: (account: string, token: string) => Promise<void>;
  onSaveGPGKey?: (keyId: string, privateKey: string) => Promise<void>;

  /**
   * Bound audit repo root + git service.
   * Needed for managing authorized signers.
   */
  repoRoot?: string;
  gitService?: SignerGit & Partial<GitConfigReader>;

  /**
   * Local protection status + checklist.
   */
  protection?: AuditProtection;

  /**
   * The repository has a signer manifest committed at HEAD: every commit is
   * signed (commitSigning) — the switch is on and locked, with the reason.
   */
  signingRequired?: boolean;
}

// ==================== COMPONENT ====================

export const AuditConfigDialog: React.FC<AuditConfigDialogProps> = ({
  open,
  config,
  onSave,
  onClose,
  onSaveCredential,
  onSaveGPGKey,
  repoRoot,
  gitService,
  protection,
  signingRequired = false,
}) => {
  const { t } = useTranslation();

  // ==================== STATE ====================

  const [activeTab, setActiveTab] = useState(0);
  const [localConfig, setLocalConfig] = useState<AuditConfig>(() =>
    normalizeAuditConfig(config),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Custom round names
  const [newRoundName, setNewRoundName] = useState("");

  // PAT input
  const [patToken, setPatToken] = useState("");

  // Signer form
  const [newPrincipal, setNewPrincipal] = useState("");
  const [newPubkey, setNewPubkey] = useState("");
  // the picked file held no public key line (file:pickPublicKey, 0.22 item 35b)
  const [pubkeyPickError, setPubkeyPickError] = useState(false);
  const [newMaintainer, setNewMaintainer] = useState(false);
  /** What the repository's git config says about signing (0.21 item 38). */
  const [gitSigning, setGitSigning] = useState<GitDerivedInfo["signing"]>(undefined);

  // ==================== SIGNERS ====================

  const signers = useAuditSigners(repoRoot, gitService, localConfig);

  const signerEntries = signers.entries;
  const maintainerList = maintainers(signerEntries);

  const manifestEmpty = signerEntries.length === 0;
  const noMaintainer = !manifestEmpty && maintainerList.length === 0;

  // ==================== EFFECTS ====================

  useEffect(() => {
    if (!open) return;

    /**
     * Seed the unified signing block from the legacy gpg config.
     * This keeps older projects compatible.
     */
    const signing = config.signing ?? {
      enabled: !!config.gpg?.enabled,
      format: "gpg" as const,
      keyId: config.gpg?.keyId,
    };
    setLocalConfig({
      ...normalizeAuditConfig(config),
      // With a committed manifest signing is not a choice (signingRequired).
      signing: signingRequired ? { ...signing, enabled: true } : signing,
    });

    setError(null);
    setPatToken("");
    setGitSigning(undefined);

    // Always start on General when opening the dialog.
    setActiveTab(0);

    // Reset signer form.
    setNewPrincipal("");
    setNewPubkey("");
    setNewMaintainer(false);

    /**
     * Auto-populate still-empty fields from the bound git repo.
     * Non-destructive and in-memory only.
     */
    const raw = gitService?.raw;

    if (!raw) return;

    let cancelled = false;

    void (async () => {
      const info = await readGitDerivedInfo({ raw });

      if (!cancelled) {
        setGitSigning(info.signing);
        setLocalConfig((prev) => deriveAuditConfigFromGit(prev, info));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, config, gitService, signingRequired]);

  /** "From the repository's git config" when the field shows git's key. */
  const fromGitHint = (format: SigningFormat, value: string | undefined): string | undefined => {
    const fromGit = gitSigningKeyFor(gitSigning, format);
    return fromGit && value === fromGit
      ? t("audit.config.signingKeyFromGit", {
          defaultValue: "From the repository's git config (user.signingkey) — git signs with it.",
        })
      : undefined;
  };

  // ==================== HANDLERS ====================

  const handleSave = async () => {
    setError(null);
    setIsSaving(true);

    try {
      // Validate configuration
      if (!localConfig.author.name || !localConfig.author.email) {
        throw new Error(
          t("audit.config.authorRequired", {
            defaultValue: "Author name and email are required",
          }),
        );
      }

      // Save PAT if provided
      if (patToken && onSaveCredential) {
        const account = localConfig.remoteUrl || "default";

        await onSaveCredential(account, patToken);

        localConfig.auth.patAccount = account;
      }

      await onSave(normalizeAuditConfig(localConfig));
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("audit.errors.saveConfigFailed", {
              defaultValue: "Failed to save configuration",
            }),
      );
    } finally {
      setIsSaving(false);
    }
  };

  // ==================== ROUND NAMES ====================

  const handleAddRoundName = () => {
    const label = newRoundName.trim();
    if (!label) return;

    // One language-independent label: shown verbatim in the round selector and
    // committed verbatim, regardless of the app's UI language.
    const customRound: RoundName = {
      id: `custom-${Date.now()}`,
      label,
      isCustom: true,
    };

    setLocalConfig((prev) => ({
      ...prev,
      customRoundNames: [...prev.customRoundNames, customRound],
    }));

    setNewRoundName("");
  };

  const handleDeleteRoundName = (id: string) => {
    setLocalConfig((prev) => ({
      ...prev,
      customRoundNames: prev.customRoundNames.filter((r) => r.id !== id),
    }));
  };

  // ==================== FILE PICKERS ====================

  /**
   * Browse for SSH signing key.
   */
  const handleBrowseSigningKey = async () => {
    const api = window.electron?.file;

    if (!api?.pickKeyPath) return;

    const res = await api.pickKeyPath({
      title: t("audit.config.pickSigningKeyTitle", {
        defaultValue: "Select SSH signing key",
      }),
      defaultPath: "~/.ssh",
      buttonLabel: t("audit.config.pickButton", { defaultValue: "Select" }),
      filters: [
        {
          name: t("audit.config.filterSshPublicKeys", {
            defaultValue: "SSH public keys",
          }),
          extensions: ["pub"],
        },
        {
          name: t("audit.config.filterAllFiles", { defaultValue: "All files" }),
          extensions: ["*"],
        },
      ],
    });

    if (res.success && res.data) {
      setLocalConfig((prev) => ({
        ...prev,
        signing: {
          ...prev.signing!,
          sshSigningKeyPath: res.data,
        },
      }));
    }
  };

  /**
   * Browse for SSH authentication key.
   */
  // The SSH key path checked in the main process (0.20.1): a .pub, a missing
  // file … is named at the field; the browse dialog's pick is checked the same.
  const keyCheck = useSshKeyCheck(localConfig.auth.sshKeyPath, localConfig.auth.method === "ssh");
  const KEY_TYPE_NAME: Record<string, string> = { rsa: "RSA", ed25519: "Ed25519", ecdsa: "ECDSA", dsa: "DSA", sk: "FIDO (sk)" };
  const keyProblem =
    keyCheck && keyCheck.status !== "ok"
      ? t(`audit.config.sshKeyCheck.${keyCheck.status}`, {
          defaultValue: {
            missing: "No file at this path.",
            public_key: "This is a public key (.pub) — push needs the private key.",
            not_a_private_key: "This file is no private SSH key (no \"BEGIN … PRIVATE KEY\" line).",
            permissions_too_open: "Other users can read this key, so ssh refuses it — make it readable by you only (chmod 600).",
          }[keyCheck.status],
        })
      : null;
  const keyTypeNote =
    keyCheck?.status === "ok" && keyCheck.keyType && KEY_TYPE_NAME[keyCheck.keyType]
      ? t("audit.config.sshKeyCheck.ok", { defaultValue: "Private key ({{type}}).", type: KEY_TYPE_NAME[keyCheck.keyType] })
      : null;
  const applySuggestedKey = (privateKeyPath: string) =>
    setLocalConfig((prev) => ({ ...prev, auth: { ...prev.auth, sshKeyPath: privateKeyPath } }));

  const handleBrowseAuthKey = async () => {
    const api = window.electron?.file;

    if (!api?.pickKeyPath) return;

    const res = await api.pickKeyPath({
      title: t("audit.config.pickAuthKeyTitle", {
        defaultValue: "Select SSH key",
      }),
      defaultPath: "~/.ssh",
      buttonLabel: t("audit.config.pickButton", { defaultValue: "Select" }),
      filters: [
        {
          name: t("audit.config.filterAllFiles", { defaultValue: "All files" }),
          extensions: ["*"],
        },
      ],
    });

    if (res.success && res.data) {
      setLocalConfig((prev) => ({
        ...prev,
        auth: {
          ...prev.auth,
          sshKeyPath: res.data,
        },
      }));
    }
  };

  /**
   * Browse for authorized signer public key. The main process reads the file
   * and returns one OpenSSH public key line (0.22 item 35b); that line is
   * inserted into the form.
   */
  const handleBrowsePubkey = async () => {
    const api = window.electron?.file;

    if (!api?.pickPublicKey) return;

    const picked = await api.pickPublicKey({
      title: t("audit.config.pickSignerPubkeyTitle", {
        defaultValue: "Select signer public key (.pub)",
      }),
      defaultPath: "~/.ssh",
      buttonLabel: t("audit.config.pickButton", { defaultValue: "Select" }),
      filters: [
        {
          name: t("audit.config.filterSshPublicKeys", {
            defaultValue: "SSH public keys",
          }),
          extensions: ["pub"],
        },
        {
          name: t("audit.config.filterAllFiles", { defaultValue: "All files" }),
          extensions: ["*"],
        },
      ],
    });

    if (picked.success && picked.data) {
      setNewPubkey(picked.data.trim());
      setPubkeyPickError(false);
    } else if (picked.error !== "canceled") {
      setPubkeyPickError(true);
    }
  };

  // ==================== SIGNERS ====================

  const handleAddSigner = async () => {
    /**
     * Empty manifest:
     * The first signer must always be a maintainer.
     */
    const asMaintainer = manifestEmpty || newMaintainer;

    const ok = await signers.addSigner(
      newPrincipal.trim(),
      newPubkey.trim(),
      asMaintainer,
    );

    if (ok) {
      setNewPubkey("");
      setNewPrincipal("");
      setNewMaintainer(false);
    }
  };

  /**
   * Repair a manifest that has no maintainer.
   */
  const handleFixMaintainer = async () => {
    const target =
      signerEntries.find((e) => e.principal === config.author.email) ??
      (signerEntries.length === 1 ? signerEntries[0] : undefined);

    if (target) {
      await signers.setRole(target.keyType, target.keyBlob, true);
    }
  };

  // ==================== RENDER ====================

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {t("audit.config.title", {
          defaultValue: "Git Configuration",
        })}
      </DialogTitle>

      {/* ==================== TABS ==================== */}
      {/* Outside DialogContent: the tab bar stays, only the content below
          scrolls (manual test 0.21 F1). */}

      <Box
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          px: 3,
        }}
      >
        <Tabs value={activeTab} onChange={(_, value) => setActiveTab(value)}>
          <Tab
            label={t("audit.config.tabs.general", {
              defaultValue: "General",
            })}
          />

          <Tab
            label={t("audit.config.tabs.auth", {
              defaultValue: "Authentication",
            })}
          />

          <Tab
            label={t("audit.config.tabs.rounds", {
              defaultValue: "Round Names",
            })}
          />

          <Tab
            label={t("audit.config.tabs.signing", {
              defaultValue: "Signing",
            })}
          />

          {localConfig.signing?.enabled && (
            <Tab
              label={t("audit.config.tabs.protection", {
                defaultValue: "Protection",
              })}
            />
          )}
        </Tabs>
      </Box>

      <DialogContent
        sx={{
          height: 472,
          overflowY: "auto",
          pt: "16px !important",
        }}
      >
        {/* ==================== ERROR ==================== */}

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* ========================================================= */}
        {/* TAB 0: GENERAL                                           */}
        {/* ========================================================= */}

        {activeTab === 0 && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {/* Provider */}

            <FormControl fullWidth>
              <FormLabel>
                {t("audit.config.provider", {
                  defaultValue: "Git Provider",
                })}
              </FormLabel>

              <Select
                value={localConfig.provider}
                onChange={(e) =>
                  setLocalConfig((prev) => ({
                    ...prev,
                    provider: e.target.value as GitProvider,
                  }))
                }
                size="small"
              >
                {GIT_PROVIDERS.map((provider) => (
                  <MenuItem key={provider.id} value={provider.id}>
                    {provider.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Remote URL */}

            <TextField
              label={t("audit.config.remoteUrl", {
                defaultValue: "Remote Repository URL",
              })}
              value={localConfig.remoteUrl || ""}
              onChange={(e) =>
                setLocalConfig((prev) => ({
                  ...prev,
                  remoteUrl: e.target.value,
                }))
              }
              placeholder="https://github.com/user/repo.git"
              size="small"
              fullWidth
            />

            {/* Default Branch */}

            <TextField
              label={t("audit.config.defaultBranch", {
                defaultValue: "Default Branch",
              })}
              value={localConfig.defaultBranch}
              onChange={(e) =>
                setLocalConfig((prev) => ({
                  ...prev,
                  defaultBranch: e.target.value,
                }))
              }
              size="small"
              fullWidth
            />

            <Divider />

            {/* Author Name */}

            <TextField
              label={t("audit.config.authorName", {
                defaultValue: "Author Name",
              })}
              value={localConfig.author.name}
              onChange={(e) =>
                setLocalConfig((prev) => ({
                  ...prev,
                  author: {
                    ...prev.author,
                    name: e.target.value,
                  },
                }))
              }
              size="small"
              fullWidth
              required
            />

            {/* Author Email */}

            <TextField
              label={t("audit.config.authorEmail", {
                defaultValue: "Author Email",
              })}
              value={localConfig.author.email}
              onChange={(e) =>
                setLocalConfig((prev) => ({
                  ...prev,
                  author: {
                    ...prev.author,
                    email: e.target.value,
                  },
                }))
              }
              type="email"
              size="small"
              fullWidth
              required
            />
          </Box>
        )}

        {/* ========================================================= */}
        {/* TAB 1: AUTHENTICATION                                    */}
        {/* ========================================================= */}

        {activeTab === 1 && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <FormControl component="fieldset">
              <FormLabel component="legend">
                {t("audit.config.authMethod", {
                  defaultValue: "Authentication Method",
                })}
              </FormLabel>

              <RadioGroup
                value={localConfig.auth.method}
                onChange={(e) =>
                  setLocalConfig((prev) => ({
                    ...prev,
                    auth: {
                      ...prev.auth,
                      method: e.target.value as AuthMethod,
                    },
                  }))
                }
              >
                <FormControlLabel
                  value="pat"
                  control={<Radio />}
                  label={t("audit.config.authPAT", {
                    defaultValue: "Personal Access Token",
                  })}
                />

                <FormControlLabel
                  value="ssh"
                  control={<Radio />}
                  label={t("audit.config.authSSH", {
                    defaultValue: "SSH Key",
                  })}
                />
              </RadioGroup>
            </FormControl>

            {/* PAT */}

            {localConfig.auth.method === "pat" && (
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                <Alert severity="info">
                  {t("audit.config.patInfo", {
                    defaultValue:
                      "Personal Access Token will be securely stored in your system keychain.",
                  })}
                </Alert>

                <TextField
                  label={t("audit.config.patToken", {
                    defaultValue: "Personal Access Token",
                  })}
                  value={patToken}
                  onChange={(e) => setPatToken(e.target.value)}
                  type="password"
                  placeholder="ghp_xxxxxxxxxxxx"
                  helperText={t("audit.config.patHelp", {
                    defaultValue:
                      "Enter your PAT with 'repo' permissions. Leave empty to keep existing token.",
                  })}
                  size="small"
                  fullWidth
                  InputProps={{
                    endAdornment: localConfig.auth.patAccount && (
                      <Chip
                        label={t("audit.config.stored", {
                          defaultValue: "Stored",
                        })}
                        size="small"
                        color="success"
                      />
                    ),
                  }}
                />
              </Box>
            )}

            {/* SSH Authentication */}

            {localConfig.auth.method === "ssh" && (
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                <Alert severity="info">
                  {t("audit.config.sshInfo", {
                    defaultValue:
                      "SSH authentication uses your SSH setup: ssh-agent, ~/.ssh/config and the default keys (~/.ssh/id_ed25519, ~/.ssh/id_rsa).",
                  })}
                </Alert>

                <Box
                  sx={{
                    display: "flex",
                    gap: 1,
                    alignItems: "flex-start",
                  }}
                >
                  <TextField
                    label={t("audit.config.sshKeyPath", {
                      defaultValue: "SSH Key Path (optional)",
                    })}
                    value={localConfig.auth.sshKeyPath || ""}
                    onChange={(e) =>
                      setLocalConfig((prev) => ({
                        ...prev,
                        auth: {
                          ...prev.auth,
                          sshKeyPath: e.target.value,
                        },
                      }))
                    }
                    placeholder="~/.ssh/id_audit"
                    error={!!keyProblem}
                    helperText={
                      <>
                        {keyProblem ?? keyTypeNote ?? null}
                        {keyCheck?.status === "public_key" && keyCheck.privateKeyPath && (
                          <>
                            {" "}
                            <Link
                              component="button"
                              type="button"
                              data-testid="ssh-key-use-private"
                              onClick={() => applySuggestedKey(keyCheck.privateKeyPath!)}
                            >
                              {t("audit.config.sshKeyCheck.usePrivate", {
                                defaultValue: "Use {{path}} instead",
                                path: keyCheck.privateKeyPath,
                              })}
                            </Link>
                          </>
                        )}
                        {(keyProblem || keyTypeNote) && <br />}
                        {t("audit.config.sshKeyPathHelp", {
                          defaultValue:
                            "Path to the private key (not .pub). Push uses this key (IdentitiesOnly). Empty: your SSH setup decides. GIT_SSH_COMMAND or GIT_SSH in your environment take precedence over this field.",
                        })}
                      </>
                    }
                    FormHelperTextProps={{ component: "div" } as never}
                    inputProps={{ "data-testid": "ssh-key-path" }}
                    size="small"
                    fullWidth
                  />

                  <Button
                    variant="outlined"
                    size="small"
                    onClick={handleBrowseAuthKey}
                    sx={{
                      whiteSpace: "nowrap",
                      height: 40,
                    }}
                  >
                    {t("audit.config.browse", {
                      defaultValue: "Browse…",
                    })}
                  </Button>
                </Box>
              </Box>
            )}
          </Box>
        )}

        {/* ========================================================= */}
        {/* TAB 2: ROUND NAMES                                       */}
        {/* ========================================================= */}

        {activeTab === 2 && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <Typography variant="subtitle2">
              {t("audit.config.defaultRounds", {
                defaultValue: "Default Round Names",
              })}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              {t("audit.config.defaultRoundsHelp", {
                defaultValue:
                  "Shown in your language; always committed in English so the trail stays language-independent.",
              })}
            </Typography>

            <List dense>
              {DEFAULT_ROUND_NAMES.map((round) => (
                <ListItem key={round.id}>
                  <ListItemText
                    primary={roundDisplayLabel(round, (k, f) =>
                      t(k, { defaultValue: f }),
                    )}
                    secondary={t("audit.config.committedAs", {
                      defaultValue: `committed as "${round.label}"`,
                      label: round.label,
                    })}
                  />
                </ListItem>
              ))}
            </List>

            <Divider />

            <Typography variant="subtitle2">
              {t("audit.config.customRounds", {
                defaultValue: "Custom Round Names",
              })}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              {t("audit.config.customRoundsHelp", {
                defaultValue:
                  "One label in the wording you choose. It is shown and committed exactly as typed — never translated.",
              })}
            </Typography>

            <Box sx={{ display: "flex", gap: 1 }}>
              <TextField
                value={newRoundName}
                onChange={(e) => setNewRoundName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddRoundName();
                }}
                placeholder={t("audit.config.customRoundPlaceholder", {
                  defaultValue: "Round name",
                })}
                size="small"
                fullWidth
              />

              <IconButton onClick={handleAddRoundName} color="primary">
                <AddIcon />
              </IconButton>
            </Box>

            <List dense>
              {localConfig.customRoundNames.map((round) => (
                <ListItem
                  key={round.id}
                  secondaryAction={
                    <IconButton
                      edge="end"
                      onClick={() => handleDeleteRoundName(round.id)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  }
                >
                  <ListItemText primary={round.label} />
                </ListItem>
              ))}
            </List>

            {/* TARA verification validity (ISO 21434 plan Phase 4, decision 25) */}
            <TextField
              type="number"
              size="small"
              label={t("audit.config.verificationMaxAgeDays", {
                defaultValue: "Verification counts as outdated after (days)",
              })}
              value={localConfig.verificationMaxAgeDays ?? 90}
              onChange={(e) => {
                const n = Number(e.target.value);
                setLocalConfig((prev) => ({
                  ...prev,
                  verificationMaxAgeDays: Number.isFinite(n) && n > 0 ? Math.round(n) : undefined,
                }));
              }}
              inputProps={{ min: 1, "data-testid": "audit-verification-max-age" }}
              sx={{ maxWidth: 360, mt: 1 }}
            />

            {/* R-17: reasons required, the project's reason templates */}
            <ReasonSettingsSection
              config={localConfig}
              onChange={(patch) => setLocalConfig((prev) => ({ ...prev, ...patch }))}
            />
          </Box>
        )}

        {/* ========================================================= */}
        {/* TAB 3: SIGNING + SIGNERS                                */}
        {/* ========================================================= */}

        {activeTab === 3 && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {/* ==================== SIGNING ==================== */}

            <Typography variant="subtitle1">
              {t("audit.config.signing.section", {
                defaultValue: "Commit Signing",
              })}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {t("audit.config.signing.help", {
                defaultValue:
                  "Sign audit commits cryptographically so their authenticity can be verified.",
              })}
            </Typography>

            <FormControlLabel
              control={
                <Switch
                  checked={signingRequired || !!localConfig.signing?.enabled}
                  disabled={signingRequired}
                  data-testid="audit-config-signing-switch"
                  onChange={(e) =>
                    setLocalConfig((prev) => ({
                      ...prev,
                      signing: {
                        ...(prev.signing ?? {
                          format: "ssh",
                        }),
                        enabled: e.target.checked,
                      },
                    }))
                  }
                />
              }
              label={t("audit.config.enableSigning", {
                defaultValue: "Sign commits",
              })}
            />

            {signingRequired && (
              <Alert severity="info" data-testid="audit-config-signing-required">
                {t("audit.config.signing.requiredByManifest", {
                  defaultValue:
                    "This repository signs (its history introduced a signer manifest): every commit is verified, so commits are always signed — for every project in it.",
                })}
              </Alert>
            )}

            {!localConfig.signing?.enabled && (
              <Alert severity="info">
                {t("audit.config.signing.disabled", {
                  defaultValue:
                    "Commit signing is disabled. Enable it to configure a signing key and authorized signers.",
                })}
              </Alert>
            )}

            {localConfig.signing?.enabled && (
              <>
                <FormControl size="small">
                  <FormLabel>
                    {t("audit.config.signFormat", {
                      defaultValue: "Signature format",
                    })}
                  </FormLabel>

                  <RadioGroup
                    row
                    value={localConfig.signing?.format ?? "ssh"}
                    onChange={(e) =>
                      setLocalConfig((prev) => ({
                        ...prev,
                        signing: {
                          ...prev.signing!,
                          format: e.target.value as "gpg" | "ssh",
                        },
                      }))
                    }
                  >
                    <FormControlLabel
                      value="ssh"
                      control={<Radio />}
                      label={`SSH ${t("audit.config.recommended", { defaultValue: "(recommended)" })}`}
                    />

                    <FormControlLabel
                      value="gpg"
                      control={<Radio />}
                      label="GPG"
                    />
                  </RadioGroup>
                </FormControl>

                {/* SSH Signing */}

                {localConfig.signing?.format === "ssh" ? (
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1,
                      alignItems: "flex-start",
                    }}
                  >
                    <TextField
                      label={t("audit.config.sshSigningKey", {
                        defaultValue: "SSH signing key path",
                      })}
                      value={localConfig.signing?.sshSigningKeyPath ?? ""}
                      onChange={(e) =>
                        setLocalConfig((prev) => ({
                          ...prev,
                          signing: {
                            ...prev.signing!,
                            sshSigningKeyPath: e.target.value,
                          },
                        }))
                      }
                      placeholder="~/.ssh/taraflow_signing.pub"
                      helperText={fromGitHint("ssh", localConfig.signing?.sshSigningKeyPath)}
                      FormHelperTextProps={{ "data-testid": "signing-key-from-git" } as object}
                      inputProps={{ "data-testid": "ssh-signing-key-path" }}
                      size="small"
                      fullWidth
                    />

                    <Button
                      variant="outlined"
                      size="small"
                      onClick={handleBrowseSigningKey}
                      sx={{
                        whiteSpace: "nowrap",
                        height: 40,
                      }}
                    >
                      {t("audit.config.browse", {
                        defaultValue: "Browse…",
                      })}
                    </Button>
                  </Box>
                ) : (
                  <TextField
                    label={t("audit.config.gpgKeyId", {
                      defaultValue: "GPG Key ID",
                    })}
                    value={localConfig.signing?.keyId ?? ""}
                    onChange={(e) =>
                      setLocalConfig((prev) => ({
                        ...prev,
                        signing: {
                          ...prev.signing!,
                          keyId: e.target.value,
                        },
                      }))
                    }
                    placeholder="ABCD1234"
                    helperText={fromGitHint("gpg", localConfig.signing?.keyId)}
                    FormHelperTextProps={{ "data-testid": "signing-key-from-git" } as object}
                    inputProps={{ "data-testid": "gpg-signing-key-id" }}
                    size="small"
                    fullWidth
                  />
                )}

                {/* ==================== SIGNERS ==================== */}

                <Divider sx={{ my: 1 }} />

                <Typography variant="subtitle1">
                  {t("audit.config.signers.title", {
                    defaultValue: "Authorized Signers",
                  })}
                </Typography>

                <Typography variant="body2" color="text.secondary">
                  {t("audit.config.signers.help", {
                    defaultValue:
                      "These keys are authorized to sign audit commits. Changes to the signer manifest are themselves recorded as signed audit commits.",
                  })}
                </Typography>

                {!repoRoot && (
                  <Alert severity="info">
                    {t("audit.config.signers.noRepo", {
                      defaultValue:
                        "Open a project inside its audit repo to manage authorized signers.",
                    })}
                  </Alert>
                )}

                {/* Maintainers */}

                {repoRoot && !manifestEmpty && (
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 500,
                      }}
                    >
                      {t("audit.config.signers.maintainerLine", {
                        defaultValue: "Maintainer(s):",
                      })}{" "}
                      <Typography
                        component="span"
                        variant="body2"
                        color="text.secondary"
                      >
                        {maintainerList.length
                          ? maintainerList.map((m) => m.principal).join(", ")
                          : t("audit.config.signers.none", {
                              defaultValue: "none",
                            })}
                      </Typography>
                    </Typography>
                  </Box>
                )}

                {/* No maintainer warning */}

                {noMaintainer && (
                  <Alert
                    severity="warning"
                    action={
                      <Button
                        color="inherit"
                        size="small"
                        disabled={signers.loading}
                        onClick={handleFixMaintainer}
                      >
                        {t("audit.config.signers.fixMaintainer", {
                          defaultValue: "Make me maintainer",
                        })}
                      </Button>
                    }
                  >
                    {t("audit.config.signers.noMaintainer", {
                      defaultValue:
                        "This manifest has no maintainer — no one can change it. Promote a signer to maintainer.",
                    })}
                  </Alert>
                )}

                {/* Signer error */}

                {signers.error && (
                  <Alert
                    severity="error"
                    onClose={() => signers.setError(null)}
                  >
                    {signers.error}
                  </Alert>
                )}

                {/* Existing signers */}

                <List dense>
                  {signers.entries.map((entry) => {
                    const isMaintainer = entry.role === "maintainer";

                    return (
                      <ListItem
                        key={`${entry.keyType} ${entry.keyBlob}`}
                        secondaryAction={
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 0.5,
                            }}
                          >
                            <Button
                              size="small"
                              variant="text"
                              disabled={signers.loading || !repoRoot}
                              onClick={() =>
                                signers.setRole(
                                  entry.keyType,
                                  entry.keyBlob,
                                  !isMaintainer,
                                )
                              }
                            >
                              {isMaintainer
                                ? t("audit.config.signers.demote", {
                                    defaultValue: "Revoke maintainer",
                                  })
                                : t("audit.config.signers.promote", {
                                    defaultValue: "Make maintainer",
                                  })}
                            </Button>

                            <IconButton
                              edge="end"
                              aria-label={t("audit.config.signers.remove", {
                                defaultValue: "remove signer",
                              })}
                              disabled={signers.loading || !repoRoot}
                              onClick={() =>
                                signers.removeSigner(
                                  entry.keyType,
                                  entry.keyBlob,
                                )
                              }
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Box>
                        }
                      >
                        <ListItemText
                          primary={
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <Typography variant="body2">
                                {entry.principal}
                              </Typography>

                              {isMaintainer && (
                                <Chip
                                  size="small"
                                  color="primary"
                                  label={t("audit.config.signers.maintainer", {
                                    defaultValue: "Maintainer",
                                  })}
                                />
                              )}
                            </Box>
                          }
                          secondary={`${entry.keyType} …${entry.keyBlob.slice(-16)}`}
                        />
                      </ListItem>
                    );
                  })}

                  {repoRoot && signers.entries.length === 0 && (
                    <ListItem>
                      <ListItemText
                        secondary={t("audit.config.signers.empty", {
                          defaultValue: "No authorized signers yet.",
                        })}
                      />
                    </ListItem>
                  )}
                </List>

                {/* Add signer */}

                <Divider />

                <Typography variant="subtitle2">
                  {t("audit.config.signers.add", {
                    defaultValue: "Add signer",
                  })}
                </Typography>

                <Box
                  sx={{
                    display: "flex",
                    gap: 1,
                    alignItems: "flex-start",
                  }}
                >
                  <TextField
                    label={t("audit.config.signers.principal", {
                      defaultValue: "Signer email (commit author)",
                    })}
                    value={newPrincipal}
                    onChange={(e) => setNewPrincipal(e.target.value)}
                    placeholder={config.author.email || "name@example.com"}
                    helperText={t("audit.config.signers.principalHelp", {
                      defaultValue:
                        "The commit-author email of the signer — must match how they commit.",
                    })}
                    size="small"
                    fullWidth
                  />

                  {config.author.email && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setNewPrincipal(config.author.email)}
                      sx={{
                        whiteSpace: "nowrap",
                        height: 40,
                      }}
                    >
                      {t("audit.config.signers.useMine", {
                        defaultValue: "Use mine",
                      })}
                    </Button>
                  )}
                </Box>

                <Box
                  sx={{
                    display: "flex",
                    gap: 1,
                    alignItems: "flex-start",
                  }}
                >
                  <TextField
                    label={t("audit.config.signers.pubkey", {
                      defaultValue: "Public key (.pub contents)",
                    })}
                    value={newPubkey}
                    onChange={(e) => {
                      setNewPubkey(e.target.value);
                      setPubkeyPickError(false);
                    }}
                    error={pubkeyPickError}
                    helperText={
                      pubkeyPickError
                        ? t("audit.config.signers.pubkeyNotFound", {
                            defaultValue:
                              "This file holds no OpenSSH public key line — choose the .pub file.",
                          })
                        : undefined
                    }
                    inputProps={{ "data-testid": "audit-signer-pubkey" }}
                    placeholder="ssh-ed25519 AAAA…"
                    size="small"
                    fullWidth
                    multiline
                    minRows={2}
                  />

                  <Button
                    variant="outlined"
                    size="small"
                    onClick={handleBrowsePubkey}
                    sx={{
                      whiteSpace: "nowrap",
                      height: 40,
                    }}
                  >
                    {t("audit.config.browse", {
                      defaultValue: "Browse…",
                    })}
                  </Button>
                </Box>

                <FormControlLabel
                  control={
                    <Checkbox
                      checked={manifestEmpty ? true : newMaintainer}
                      disabled={manifestEmpty}
                      onChange={(e) => setNewMaintainer(e.target.checked)}
                    />
                  }
                  label={
                    manifestEmpty
                      ? t("audit.config.signers.maintainerFirst", {
                          defaultValue:
                            "Maintainer (required for the first signer)",
                        })
                      : t("audit.config.signers.maintainerAdd", {
                          defaultValue:
                            "Grant maintainer role (may change the manifest)",
                        })
                  }
                />

                <Box>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<AddIcon />}
                    disabled={
                      signers.loading ||
                      !repoRoot ||
                      !newPrincipal.trim() ||
                      !newPubkey.trim()
                    }
                    onClick={handleAddSigner}
                  >
                    {t("audit.config.signers.addButton", {
                      defaultValue: "Add signer",
                    })}
                  </Button>
                </Box>
              </>
            )}
          </Box>
        )}

        {/* ========================================================= */}
        {/* TAB 4: PROTECTION                                        */}
        {/* ========================================================= */}

        {activeTab === 4 && (
          <Box sx={{ pt: 1 }}>
            {protection ? (
              <AuditProtectionPanel protection={protection} variant="full" />
            ) : (
              <Alert severity="info">
                {t("audit.protection.noRepo", {
                  defaultValue:
                    "Open a project inside its audit repo to see protection status.",
                })}
              </Alert>
            )}
          </Box>
        )}
      </DialogContent>

      {/* ==================== ACTIONS ==================== */}

      <DialogActions>
        <Button
          onClick={onClose}
          disabled={isSaving}
          startIcon={<CancelIcon />}
        >
          {t("common.cancel", {
            defaultValue: "Cancel",
          })}
        </Button>

        <Button
          onClick={handleSave}
          disabled={isSaving}
          variant="contained"
          color="primary"
          startIcon={<SaveIcon />}
        >
          {t("common.save", {
            defaultValue: "Save",
          })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AuditConfigDialog;