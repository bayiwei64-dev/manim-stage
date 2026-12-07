import React from "react";
import { Keyboard, X } from "lucide-react";
import { useI18n, type MessageKey } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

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
    ],
  },
  {
    titleKey: "shortcutGroupNav",
    items: [
      { keys: ["1"], labelKey: "scView1" },
      { keys: ["2"], labelKey: "scView2" },
      { keys: ["3"], labelKey: "scView3" },
      { keys: ["4"], labelKey: "scView4" },
      { keys: ["F"], labelKey: "scFocus" },
      { keys: ["?"], labelKey: "scHelp" },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const { lang, t } = useI18n();
  const shortcutsModalOpen = useWorkbenchStore((s) => s.shortcutsModalOpen);
  const setShortcutsModalOpen = useWorkbenchStore((s) => s.setShortcutsModalOpen);

  if (!shortcutsModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setShortcutsModalOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#131C31] border border-slate-400/20 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-400/15 bg-[#0F172A]/85 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {t("shortcutsTitle")}
              </h2>
              <p className="text-xs text-slate-400">{t("shortcutsSubtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
            title={t("closeBtn")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.titleKey} className="space-y-2">
              <div className="text-xs font-semibold text-sky-300/90 tracking-wide">
                {t(group.titleKey)}
              </div>
              <div className="rounded-xl border border-slate-400/15 bg-[#0F172A]/70 divide-y divide-slate-400/10">
                {group.items.map((item) => (
                  <div
                    key={item.labelKey}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">
                        {t(item.labelKey)}
                      </div>
                      {item.noteKey && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {t(item.noteKey)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          {idx > 0 && (
                            <span className="text-[10px] text-slate-500">+</span>
                          )}
                          <kbd className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[#182235] text-sky-200 border border-slate-500/40 shadow-sm">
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

        <div className="px-6 py-3 border-t border-slate-400/15 bg-[#0F172A]/80 flex items-center justify-between text-xs text-slate-400">
          <span>{t("shortcutsFooterHint")}</span>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-medium transition-colors"
          >
            {t("shortcutsGotIt")}
          </button>
        </div>
      </div>
    </div>
  );
};
