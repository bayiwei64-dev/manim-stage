import React from "react";
import { Keyboard, X } from "lucide-react";
import { useI18n, type MessageKey } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton } from "../common";

interface ShortcutItem {
  keys: string[];
  labelKey: MessageKey;
  noteKey?: MessageKey;
}

const SHORTCUT_GROUPS: Array<{ titleKey: MessageKey; items: ShortcutItem[] }> = [
  {
    titleKey: "shortcutGroupRender",
    items: [
      { keys: ["Ctrl", "Enter"], labelKey: "scRender", noteKey: "scRenderNote" },
      { keys: ["Ctrl", "S"], labelKey: "scSave" },
      { keys: ["Space"], labelKey: "scSpace", noteKey: "scSpaceNote" },
    ],
  },
  {
    titleKey: "shortcutGroupEdit",
    items: [
      { keys: ["Ctrl", "Z"], labelKey: "scUndo", noteKey: "scUndoNote" },
      { keys: ["Ctrl", "Shift", "Z"], labelKey: "scRedo" },
      { keys: ["Ctrl", "D"], labelKey: "scDuplicate" },
      { keys: ["Delete"], labelKey: "scDelete", noteKey: "scDeleteNote" },
      { keys: ["Alt", "Drag"], labelKey: "scAltDrag" },
      { keys: ["Alt", "← / →"], labelKey: "scMoveShot" },
    ],
  },
  {
    titleKey: "shortcutGroupNav",
    items: [
      { keys: ["Alt", "1 / 2 / 3"], labelKey: "scStepSwitch" },
      { keys: ["["], labelKey: "scToggleDrawer" },
      { keys: ["1"], labelKey: "scView1" },
      { keys: ["2"], labelKey: "scView2" },
      { keys: ["3"], labelKey: "scView3" },
      { keys: ["4"], labelKey: "scView4" },
      { keys: ["F"], labelKey: "scFocus" },
      { keys: ["?"], labelKey: "scHelp" },
    ],
  },
];

/**
 * Keyboard Shortcuts Reference Modal (warm light Concept A restyle + §5.21 new shortcuts).
 */
export const ShortcutsModal: React.FC = () => {
  const { lang, t } = useI18n();
  const shortcutsModalOpen = useWorkbenchStore((s) => s.shortcutsModalOpen);
  const setShortcutsModalOpen = useWorkbenchStore(
    (s) => s.setShortcutsModalOpen
  );

  if (!shortcutsModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-[rgba(43,37,64,0.22)] backdrop-blur-[2px] p-4"
      onClick={() => setShortcutsModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        className="w-full max-w-xl rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 overflow-hidden flex flex-col max-h-[86vh] animate-ms-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-ms-line flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-ms-sm bg-primary-50 text-primary-600 grid place-items-center">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="shortcuts-modal-title"
                className="text-[16px] font-extrabold text-ms-ink"
              >
                {t("shortcutsTitle")}
              </h2>
              <p className="text-[12.5px] text-ms-muted">
                {t("shortcutsSubtitle")}
              </p>
            </div>
          </div>
          <IconButton
            aria-label={t("closeBtn")}
            size="sm"
            onClick={() => setShortcutsModalOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.titleKey} className="space-y-2">
              <div className="text-[12px] font-bold text-ms-faint tracking-[0.4px] uppercase px-0.5">
                {t(group.titleKey)}
              </div>
              <div className="rounded-ms-md border-[1.5px] border-ms-line bg-ms-surface-2 divide-y divide-ms-line">
                {group.items.map((item) => (
                  <div
                    key={item.labelKey}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-ms-ink">
                        {t(item.labelKey)}
                      </div>
                      {item.noteKey && (
                        <div className="text-[11.5px] text-ms-faint mt-0.5">
                          {t(item.noteKey)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          {idx > 0 && (
                            <span className="text-[11px] text-ms-faint">+</span>
                          )}
                          <kbd className="px-2 py-0.5 rounded-ms-xs text-[11.5px] font-mono font-bold bg-ms-surface text-primary-700 border border-ms-line-strong shadow-ms-1">
                            {k === "Drag" && lang === "zh" ? "拖拽" : k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-ms-line bg-ms-surface-2 flex items-center justify-between text-[12.5px] text-ms-muted">
          <span>{t("shortcutsFooterHint")}</span>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShortcutsModalOpen(false)}
          >
            {t("shortcutsGotIt")}
          </Button>
        </div>
      </div>
    </div>
  );
};
