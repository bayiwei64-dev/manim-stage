import { useCallback } from "react";
import { useWorkbenchStore } from "../store/useWorkbenchStore";
import {
  t as translate,
  type Language,
  type MessageKey,
} from "./messages";

export {
  ANIM_FRIENDLY_NAMES,
  BLOCK_FRIENDLY_NAMES,
  EASING_FRIENDLY_LABELS,
  LANG_STORAGE_KEY,
  MESSAGES,
  getFriendlyAnimName,
  getFriendlyBlockName,
  getFriendlyEasingLabel,
  getLocalizedAnimationMeta,
  getLocalizedCategoryLabel,
  getLocalizedColorName,
  getLocalizedDiagnostic,
  getLocalizedEasingLabel,
  getLocalizedFieldLabel,
  getLocalizedLatexSnippet,
  getLocalizedObjectMeta,
  persistLanguage,
  resolveInitialLanguage,
  t,
  type Language,
  type MessageKey,
} from "./messages";

export function useI18n(): {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
} {
  const lang = useWorkbenchStore((s) => s.lang);
  const setLang = useWorkbenchStore((s) => s.setLang);

  const boundT = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) =>
      translate(lang, key, params),
    [lang]
  );

  return { lang, setLang, t: boundT };
}
