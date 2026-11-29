import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Edit3,
  Save,
  X,
  Plus,
  Trash2,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import type { SourceBinding, DriftStatus } from "shared";
import { hasUrlCredentials } from "shared/utils/url-credentials";
import { useSourceBindings } from "../hooks/use-source-bindings";
import {
  SOURCE_REF_TYPE_OPTIONS,
  isSourceBindingComplete,
  looksLikeLocalPath,
} from "../utils/source-binding-utils";
import {
  resolveSourceBinding,
  extractRepoHost,
} from "../services/source-binding-service";
import { checkAndRecordDrift } from "../services/source-binding-drift";
import { driftStatusSeverity } from "../services/source-binding-findings";
import { NetworkConsentDialog } from "./network-consent-dialog";

// ==================== SOURCE BINDINGS SECTION ====================
// Phase 1 fields (repo URL, ref type, ref label) plus Phase 2 resolution
// (implementation plan §5): a "Resolve" action per row that calls
// `git ls-remote` via source-binding-service, gated by a one-per-host-
// per-session consent dialog. Resolution persists immediately on success
// (it's a factual outcome, not a draft edit) — it works from the read-only
// view, independent of the row-editing (isEditing) flow below, which still
// only covers the three static fields. No "detect from local checkout…"
// affordance yet (plan §3.3) — separate concern, not part of this patch.
//
// Reused for both scopes (plan §3.5/§4) via scopeLabel/scopeDescriptionKey:
// project-level ("Project source reference", wired in general-tab.tsx) and,
// later, element-level ("Implementation source reference").

interface SourceBindingsSectionProps {
  bindings: SourceBinding[];
  scopeLabel: string;
  scopeDescriptionKey: string;
  onUpdate: (bindings: SourceBinding[]) => void;
}

// Why "Resolve" failed, in words (manual test 2026-11-17: before, every
// failure was "Could not reach <host>").
const FAILURE_TEXT = {
  not_found: "{{host}} has no such repository — or it is private and you have no access. Check the URL.",
  no_access: "{{host}} refused access. A private repository needs stored git credentials (credential helper or SSH key).",
  offline: "Could not connect to {{host}} — no network, or the host name is wrong.",
  timeout: "{{host}} did not answer in time.",
} as const;

// An SSH refusal, what to do about it (0.20.1: ssh runs in BatchMode and no
// longer waits on a prompt in the terminal that started TARAflow).
const HINT_TEXT = {
  host_key:
    "SSH does not know this host's key yet. Connect to {{host}} once in a terminal (e.g. ssh -T git@{{host}}) and confirm the key — TARAflow does not ask.",
  ssh_key:
    "SSH accepted none of your keys. TARAflow asks for no password or passphrase: a key with a passphrase has to be loaded into the ssh-agent (ssh-add), and its public key stored at {{host}}.",
} as const;

// Where Resolve takes its SSH credentials from (0.20.1, design note
// doc/design/Open/Audit/ssh-key-handling-design.md step 3 / R-12 (b)): the user's SSH
// setup — the audit settings' key does not apply here.
const SSH_SETUP_TEXT =
  "Resolve uses your SSH setup (~/.ssh/config, ssh-agent) — the SSH key of the audit settings is not used here.";
const AZURE_SSH_TEXT =
  "Azure DevOps takes RSA keys only; its SSH public keys expire (by default after a year) and are stored per organisation (User settings → SSH public keys).";

/** An SSH remote: scp-like "user@host:path" or "ssh://…". */
export function isSshRepoUrl(url: string): boolean {
  const u = url.trim();
  return /^ssh:\/\//i.test(u) || /^[\w.-]+@[^/:\s]+:(?!\/\/)/.test(u);
}

const AZURE_SSH_HOSTS = new Set(["ssh.dev.azure.com", "vs-ssh.visualstudio.com"]);

interface PendingConsent {
  host: string;
  resolve: (allowed: boolean) => void;
}

export const SourceBindingsSection: React.FC<SourceBindingsSectionProps> = ({
  bindings,
  scopeLabel,
  scopeDescriptionKey,
  onUpdate,
}) => {
  const { t } = useTranslation();
  const {
    isEditing,
    draft,
    startEdit,
    cancelEdit,
    addRow,
    updateRow,
    removeRow,
    setIsEditing,
  } = useSourceBindings(bindings);

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolveErrors, setResolveErrors] = useState<Record<string, string>>(
    {},
  );
  const [pendingConsent, setPendingConsent] =
    useState<PendingConsent | null>(null);

  // Drift (Phase 3). The live status badge is SESSION state, deliberately not
  // persisted (plan §3.2) — recomputed on demand. Only a genuine transition
  // (a new DriftEvent) is persisted, via onUpdate below.
  const [driftCheckingId, setDriftCheckingId] = useState<string | null>(null);
  const [driftStatuses, setDriftStatuses] = useState<
    Record<string, DriftStatus>
  >({});
  const [driftErrors, setDriftErrors] = useState<Record<string, string>>({});
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);

  const handleEdit = () => startEdit(bindings);
  const handleCancel = () => cancelEdit(bindings);
  // A URL with credentials is not stored (review 2026-11-11): the project file
  // travels — with the component import into every machine that imports it.
  const withCredentials = draft.some((b) => hasUrlCredentials(b.repoUrl));
  const handleSave = () => {
    if (withCredentials) return;
    onUpdate(draft);
    setIsEditing(false);
  };

  const requestConsent = (host: string): Promise<boolean> =>
    new Promise((resolvePromise) => {
      setPendingConsent({ host, resolve: resolvePromise });
    });

  const handleConsentAllow = () => {
    pendingConsent?.resolve(true);
    setPendingConsent(null);
  };

  const handleConsentDeny = () => {
    pendingConsent?.resolve(false);
    setPendingConsent(null);
  };

  const handleResolve = async (row: SourceBinding) => {
    setResolvingId(row.id);
    setResolveErrors((errs) => {
      const next = { ...errs };
      delete next[row.id];
      return next;
    });

    const result = await resolveSourceBinding(row, requestConsent);

    setResolvingId(null);

    if (!result.success || !result.reachable) {
      const message =
        result.error === "consent_denied"
          ? t("sourceBinding.resolveError.consentDenied", {
              defaultValue: "Network access was not allowed.",
            })
          : result.failure && result.failure !== "unknown"
            ? t(`sourceBinding.resolveError.${result.failure}`, {
                host: extractRepoHost(row.repoUrl),
                defaultValue: FAILURE_TEXT[result.failure],
              })
            : t("sourceBinding.resolveError.unreachable", {
                host: extractRepoHost(row.repoUrl),
                defaultValue: "Could not reach {{host}}.",
              });
      const hint = result.hint
        ? t(`sourceBinding.resolveError.hint.${result.hint}`, {
            host: extractRepoHost(row.repoUrl),
            defaultValue: HINT_TEXT[result.hint],
          })
        : null;
      // a refused SSH access: where the credentials come from, and Azure
      // DevOps' own rules
      const host = extractRepoHost(row.repoUrl);
      const sshNotes =
        result.failure === "no_access" && isSshRepoUrl(row.repoUrl)
          ? [
              t("sourceBinding.sshSetup", { defaultValue: SSH_SETUP_TEXT }),
              ...(AZURE_SSH_HOSTS.has(host.toLowerCase())
                ? [t("sourceBinding.resolveError.azureSsh", { defaultValue: AZURE_SSH_TEXT })]
                : []),
            ]
          : [];
      setResolveErrors((errs) => ({ ...errs, [row.id]: [message, hint, ...sshNotes].filter(Boolean).join(" ") }));
      return;
    }

    if (result.sha === null || result.sha === undefined) {
      setResolveErrors((errs) => ({
        ...errs,
        [row.id]: t("sourceBinding.resolveError.refNotFound", {
          ref: row.refLabel,
          defaultValue: 'Reached the repository, but "{{ref}}" was not found there.',
        }),
      }));
      return;
    }

    onUpdate(
      bindings.map((b) =>
        b.id === row.id
          ? {
              ...b,
              resolvedCommitSha: result.sha as string,
              resolvedAt: new Date().toISOString(),
            }
          : b,
      ),
    );
  };

  // A drift check re-resolves the current remote state and compares it to the
  // recorded pin — the orchestrator owns consent, classification, and the
  // transition-only recording. We persist only when it reports a genuine
  // transition, so a clean/repeat check never churns the project file; a
  // check that didn't run (consent denied / engine unavailable) records
  // nothing and just surfaces a message.
  const handleCheckDrift = async (row: SourceBinding) => {
    setDriftCheckingId(row.id);
    setDriftErrors((errs) => {
      const next = { ...errs };
      delete next[row.id];
      return next;
    });

    const outcome = await checkAndRecordDrift(row, requestConsent);
    setDriftCheckingId(null);

    if (!outcome.ran) {
      const message =
        outcome.reason === "consent_denied"
          ? t("sourceBinding.resolveError.consentDenied", {
              defaultValue: "Network access was not allowed.",
            })
          : t("sourceBinding.drift.checkFailed", {
              host: extractRepoHost(row.repoUrl),
              defaultValue: "Could not check {{host}} for changes.",
            });
      setDriftErrors((errs) => ({ ...errs, [row.id]: message }));
      return;
    }

    setDriftStatuses((s) => ({ ...s, [row.id]: outcome.status }));
    if (outcome.recorded) {
      onUpdate(bindings.map((b) => (b.id === row.id ? outcome.binding : b)));
    }
  };

  const rows = isEditing ? draft : bindings;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-semibold text-gray-900">{scopeLabel}</h3>
        {!isEditing ? (
          <button
            onClick={handleEdit}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          >
            <Edit3 className="w-4 h-4" />
            {t("common.edit")}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={handleCancel}
              className="flex items-center gap-1 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
              {t("common.cancel")}
            </button>
            <button
              onClick={handleSave}
              disabled={withCredentials}
              data-testid="source-binding-save"
              className="flex items-center gap-1 px-3 py-1.5 text-sm text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {t("common.save")}
            </button>
          </div>
        )}
      </div>

      <p className="text-sm text-gray-500 mb-4">{t(scopeDescriptionKey)}</p>

      {rows.length === 0 && !isEditing && (
        <p className="text-sm text-gray-400 py-2">
          {t("sourceBinding.empty", {
            defaultValue: "No source references recorded.",
          })}
        </p>
      )}

      <div className="space-y-3">
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-12 gap-3 items-start border border-gray-200 rounded-lg p-3"
          >
            {/* Repo URL */}
            <div className="col-span-5">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {t("sourceBinding.repoUrl", {
                  defaultValue: "Repository URL",
                })}
              </label>
              {isEditing ? (
                <>
                  <input
                    type="text"
                    value={row.repoUrl}
                    onChange={(e) =>
                      updateRow(row.id, { repoUrl: e.target.value })
                    }
                    placeholder="https://github.com/org/repo.git"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  {hasUrlCredentials(row.repoUrl) && (
                    <p className="flex items-center gap-1 text-xs text-red-600 mt-1" data-testid="source-binding-credentials">
                      <AlertTriangle className="w-3 h-3" />
                      {t("sourceBinding.credentialsInUrl", {
                        defaultValue:
                          "The URL contains credentials — remove them: the project file is shared (and copied into every TARA importing it). A private repository uses stored credentials.",
                      })}
                    </p>
                  )}
                  {isSshRepoUrl(row.repoUrl) && (
                    <p className="text-xs text-gray-500 mt-1" data-testid="source-binding-ssh-setup">
                      {t("sourceBinding.sshSetup", { defaultValue: SSH_SETUP_TEXT })}
                    </p>
                  )}
                  {looksLikeLocalPath(row.repoUrl) && (
                    <p className="flex items-center gap-1 text-xs text-amber-600 mt-1">
                      <AlertTriangle className="w-3 h-3" />
                      {t("sourceBinding.localPathWarning", {
                        defaultValue:
                          "This looks like a local path — only the remote URL is stored.",
                      })}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-900 break-all">
                    {row.repoUrl || "-"}
                  </p>
                  {/* Stored before the editor refused it (review 2026-11-11): cleaning
                      is not enough — the token stays in the git history. */}
                  {hasUrlCredentials(row.repoUrl) && (
                    <p className="flex items-start gap-1 text-xs text-red-600 mt-1" data-testid="source-binding-credentials-stored">
                      <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                      {t("sourceBinding.credentialsStored", {
                        defaultValue:
                          "This URL contains credentials. Clean the URL (Edit) and revoke the token at the repository provider — it stays in the history of every repository this file was committed to.",
                      })}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Ref type */}
            <div className="col-span-3">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {t("sourceBinding.refType.label", {
                  defaultValue: "Ref type",
                })}
              </label>
              {isEditing ? (
                <select
                  value={row.refType}
                  onChange={(e) =>
                    updateRow(row.id, {
                      refType: e.target.value as SourceBinding["refType"],
                    })
                  }
                  className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {SOURCE_REF_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {t(opt.nameKey, { defaultValue: opt.id })}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-gray-900">
                  {t(
                    SOURCE_REF_TYPE_OPTIONS.find((o) => o.id === row.refType)
                      ?.nameKey ?? row.refType,
                    { defaultValue: row.refType },
                  )}
                </p>
              )}
            </div>

            {/* Ref label */}
            <div className="col-span-3">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {t("sourceBinding.refLabel", { defaultValue: "Ref label" })}
              </label>
              {isEditing ? (
                <input
                  type="text"
                  value={row.refLabel}
                  onChange={(e) =>
                    updateRow(row.id, { refLabel: e.target.value })
                  }
                  placeholder={t("sourceBinding.refLabelPlaceholder", {
                    defaultValue: "main, v2.3.1…",
                  })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              ) : (
                <p className="text-sm text-gray-900">{row.refLabel || "-"}</p>
              )}
            </div>

            {/* Remove row */}
            {isEditing && (
              <div className="col-span-1 flex justify-end pt-5">
                <button
                  onClick={() => removeRow(row.id)}
                  aria-label={t("common.remove", { defaultValue: "Remove" })}
                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Resolution status + action — read-only view only; editing a
                row's fields and resolving it are separate actions. */}
            {!isEditing && isSourceBindingComplete(row) && (
              <div className="col-span-12 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs">
                  {row.resolvedCommitSha ? (
                    <span className="flex items-center gap-1 text-green-700">
                      <CheckCircle2 className="w-3 h-3" />
                      {t("sourceBinding.resolvedAs", {
                        sha: row.resolvedCommitSha.slice(0, 7),
                        defaultValue: "Resolved to {{sha}}",
                      })}
                      {row.resolvedAt && (
                        <span className="text-gray-400">
                          {" "}
                          ·{" "}
                          {new Date(row.resolvedAt).toLocaleString(
                            undefined,
                            { dateStyle: "medium", timeStyle: "short" },
                          )}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-gray-400">
                      {t("sourceBinding.notResolvedYet", {
                        defaultValue: "Not yet resolved to a commit.",
                      })}
                    </span>
                  )}
                  {resolveErrors[row.id] && (
                    <p className="flex items-center gap-1 text-red-600 mt-1">
                      <AlertTriangle className="w-3 h-3" />
                      {resolveErrors[row.id]}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleResolve(row)}
                  disabled={resolvingId === row.id}
                  className="flex items-center gap-1 px-2 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${resolvingId === row.id ? "animate-spin" : ""}`}
                  />
                  {resolvingId === row.id
                    ? t("sourceBinding.resolving", {
                        defaultValue: "Resolving…",
                      })
                    : row.resolvedCommitSha
                      ? t("sourceBinding.reResolve", {
                          defaultValue: "Re-resolve",
                        })
                      : t("sourceBinding.resolve", { defaultValue: "Resolve" })}
                </button>
                </div>

                {row.resolvedCommitSha && row.refType !== "commit" && (
                  <div className="flex items-center justify-between gap-2 flex-wrap border-t border-gray-100 pt-2">
                    <div className="text-xs">
                      {driftStatuses[row.id] === "clean" && (
                        <span className="flex items-center gap-1 text-green-700">
                          <CheckCircle2 className="w-3 h-3" />
                          {t("sourceBinding.drift.status.clean", {
                            defaultValue: "In sync",
                          })}
                        </span>
                      )}
                      {driftStatuses[row.id] &&
                        driftStatuses[row.id] !== "clean" && (
                          <span
                            className={`flex items-center gap-1 ${
                              driftStatusSeverity(driftStatuses[row.id]!) ===
                              "warning"
                                ? "text-amber-600"
                                : "text-gray-500"
                            }`}
                          >
                            {driftStatusSeverity(driftStatuses[row.id]!) ===
                              "warning" && (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            {t(
                              `sourceBinding.drift.status.${driftStatuses[row.id]}`,
                              { defaultValue: driftStatuses[row.id] },
                            )}
                          </span>
                        )}
                      {driftErrors[row.id] && (
                        <p className="flex items-center gap-1 text-red-600 mt-1">
                          <AlertTriangle className="w-3 h-3" />
                          {driftErrors[row.id]}
                        </p>
                      )}
                      {row.driftEvents.length > 0 && (
                        <button
                          onClick={() =>
                            setOpenHistoryId(
                              openHistoryId === row.id ? null : row.id,
                            )
                          }
                          className="mt-1 block text-gray-500 hover:text-gray-700 underline"
                        >
                          {t("sourceBinding.drift.history", {
                            n: row.driftEvents.length,
                            defaultValue: "Drift history ({{n}})",
                          })}
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => handleCheckDrift(row)}
                      disabled={
                        driftCheckingId === row.id || resolvingId === row.id
                      }
                      className="flex items-center gap-1 px-2 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${driftCheckingId === row.id ? "animate-spin" : ""}`}
                      />
                      {driftCheckingId === row.id
                        ? t("sourceBinding.drift.checking", {
                            defaultValue: "Checking…",
                          })
                        : t("sourceBinding.drift.check", {
                            defaultValue: "Check for changes",
                          })}
                    </button>
                  </div>
                )}

                {openHistoryId === row.id && row.driftEvents.length > 0 && (
                  <ul className="text-xs text-gray-600 space-y-1 border-t border-gray-100 pt-2">
                    {row.driftEvents.map((ev) => (
                      <li key={ev.id} className="flex flex-col">
                        <span className="flex items-center gap-1 flex-wrap">
                          <span className="text-gray-400">
                            {new Date(ev.detectedAt).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                          <span>·</span>
                          <span
                            className={
                              driftStatusSeverity(ev.status) === "warning"
                                ? "text-amber-600"
                                : "text-gray-600"
                            }
                          >
                            {t(`sourceBinding.drift.status.${ev.status}`, {
                              defaultValue: ev.status,
                            })}
                          </span>
                        </span>
                        <span className="text-gray-400">
                          {ev.previousResolvedCommitSha.slice(0, 7)}
                          {" → "}
                          {ev.currentCommitSha
                            ? ev.currentCommitSha.slice(0, 7)
                            : "—"}
                        </span>
                        {ev.note && (
                          <span className="text-gray-500 italic">
                            {ev.note}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {isEditing && (
        <button
          onClick={addRow}
          className="mt-3 flex items-center gap-1 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          {t("sourceBinding.addReference", { defaultValue: "Add reference" })}
        </button>
      )}

      {pendingConsent && (
        <NetworkConsentDialog
          host={pendingConsent.host}
          onAllow={handleConsentAllow}
          onDeny={handleConsentDeny}
        />
      )}
    </div>
  );
};
