import React from 'react';
import { useTranslation } from "react-i18next";
import { Button } from "shared";

// ==================== EMPTY STATE ====================
// Shown while no project is open. The texts were English in the code
// although common.json had them in both languages (manual test 0.21).

interface EmptyStateProps {
  onOpenProject: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ onOpenProject }) => {
  const { t } = useTranslation();
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          {t("emptyState.title", { defaultValue: "No Project Open" })}
        </h2>
        <p className="text-gray-600 mb-4">
          {t("emptyState.description", {
            defaultValue: "Create a new project or open an existing one to get started.",
          })}
        </p>
        <Button onClick={onOpenProject}>
          {t("emptyState.openExisting", { defaultValue: "Open Existing Project" })}
        </Button>
      </div>
    </div>
  );
};
