import React from "react";
import type { CompileResult, RenderQuality } from "../../core";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { AnimationDrawer } from "./AnimationDrawer";
import { BlockDrawer } from "./BlockDrawer";
import { LayersPanel } from "./LayersPanel";
import { RenderDrawer } from "./RenderDrawer";

export interface DrawerHostProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

/**
 * Switches the left drawer content according to `drawerPanel` (§4.3 & §5.6-§5.10).
 */
export const DrawerHost: React.FC<DrawerHostProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const drawerPanel = useWorkbenchStore((s) => s.drawerPanel);

  switch (drawerPanel) {
    case "animations":
      return <AnimationDrawer />;
    case "render":
      return (
        <RenderDrawer
          effectiveCode={effectiveCode}
          onTriggerRender={onTriggerRender}
        />
      );
    case "layers":
      return <LayersPanel compiled={compiled} />;
    case "blocks":
    default:
      return <BlockDrawer />;
  }
};
