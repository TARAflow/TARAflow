import React from "react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "shared";
import type { SameIdPrompt } from "../../services/same-project-id";

// ==================== SAME PROJECT ID DIALOG ====================
// 0.21 item 42: shown before a file with the id of an open project (a copied
// .tara.json) replaces that project. Cancel keeps the open project.

interface SameProjectIdDialogProps {
  prompt: SameIdPrompt;
  onConfirm: () => void;
  onCancel: () => void;
}

export const SameProjectIdDialog: React.FC<SameProjectIdDialogProps> = ({ prompt, onConfirm, onCancel }) => {
  const { t } = useTranslation();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="same-project-id-title"
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
    >
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-start gap-3 p-6 pb-4 overflow-y-auto min-h-0">
          <Copy className="w-6 h-6 text-yellow-600 flex-shrink-0" />
          <div className="min-w-0">
            <h3 id="same-project-id-title" className="text-lg font-semibold text-gray-900">
              {t("dialogs.sameProjectId.title")}
            </h3>
            <p className="text-gray-600 text-sm mt-1">{t("dialogs.sameProjectId.intro", { name: prompt.openName })}</p>
            <p className="text-gray-900 text-sm font-medium mt-3">{t("dialogs.sameProjectId.openFile")}</p>
            <p className="font-mono text-xs text-gray-700 break-all" data-testid="same-id-open-path">
              {prompt.openPath}
            </p>
            <p className="text-gray-900 text-sm font-medium mt-2">{t("dialogs.sameProjectId.newFile")}</p>
            <p className="font-mono text-xs text-gray-700 break-all" data-testid="same-id-new-path">
              {prompt.newPath}
            </p>
            {prompt.unsaved && (
              <p className="text-sm text-red-800 bg-red-50 rounded p-2 mt-3" data-testid="same-id-unsaved">
                {t("dialogs.sameProjectId.unsaved", { name: prompt.openName })}
              </p>
            )}
            <p className="text-gray-600 text-sm mt-3">{t("dialogs.sameProjectId.hint")}</p>
          </div>
        </div>
        <div className="flex gap-3 px-6 pb-6 pt-4 border-t border-gray-200 flex-shrink-0">
          <Button variant="secondary" onClick={onCancel} className="flex-1">
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={onConfirm} className="flex-1">
            {t("dialogs.sameProjectId.confirm")}
          </Button>
        </div>
      </div>
    </div>
  );
};
