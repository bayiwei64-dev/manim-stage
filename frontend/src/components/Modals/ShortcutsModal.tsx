import React from "react";
import { Keyboard, X } from "lucide-react";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

interface ShortcutItem {
  keys: string[];
  label: string;
  note?: string;
}

const SHORTCUT_GROUPS: Array<{ title: string; items: ShortcutItem[] }> = [
  {
    title: "渲染与播放",
    items: [
      { keys: ["Ctrl", "Enter"], label: "渲染当前动画预览", note: "任意输入框内也生效" },
      { keys: ["Space"], label: "视频播放 / 暂停", note: "视频预览或分屏模式下" },
    ],
  },
  {
    title: "编辑与对象操作",
    items: [
      { keys: ["Ctrl", "Z"], label: "撤销上一步修改", note: "画布拖拽自动合并为 1 步" },
      { keys: ["Ctrl", "Shift", "Z"], label: "重做（或 Ctrl + Y）" },
      { keys: ["Ctrl", "D"], label: "复制当前选中的积木对象" },
      { keys: ["Delete"], label: "删除当前选中的积木对象", note: "亦支持 Backspace" },
      { keys: ["Alt", "拖拽"], label: "画布拖拽时临时关闭磁吸对齐" },
    ],
  },
  {
    title: "视图与高效导航",
    items: [
      { keys: ["1"], label: "切换到「画布排布」交互舞台" },
      { keys: ["2"], label: "切换到「视频预览」专业播放器" },
      { keys: ["3"], label: "切换到「双栏分屏」所见即源码模式" },
      { keys: ["4"], label: "切换到「实时 .py」全屏源码视图" },
      { keys: ["F"], label: "切换「专注全屏模式」（收起左右栏）" },
      { keys: ["?"], label: "打开 / 关闭此快捷键速查面板" },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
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
                工作台快捷键速查
              </h2>
              <p className="text-xs text-slate-400">
                macOS 用户可将 Ctrl 替换为 ⌘ Command
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="text-xs font-semibold text-sky-300/90 tracking-wide">
                {group.title}
              </div>
              <div className="rounded-xl border border-slate-400/15 bg-[#0F172A]/70 divide-y divide-slate-400/10">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">
                        {item.label}
                      </div>
                      {item.note && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {item.note}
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
                            {k}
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
          <span>提示：双击面板分割线可恢复默认布局宽度</span>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-medium transition-colors"
          >
            知道了
          </button>
        </div>
      </div>
    </div>
  );
};
