"use client";

import type { CSSProperties, Ref } from "react";

type StarkViewerProps = {
  src?: string;
  initialView?: "interior" | "exterior";
  background?: boolean;
  className?: string;
  height?: CSSProperties["height"];
  iframeRef?: Ref<HTMLIFrameElement>;
};

export function StarkViewer({
  src = "/models/stark/viewer.html",
  initialView = "interior",
  background = false,
  className,
  height = "100%",
  iframeRef,
}: StarkViewerProps) {
  const base = src.split("#")[0].split("?")[0];
  const url = `${base}${background ? "?bg=1" : ""}${initialView === "exterior" || background ? "#exterior" : ""}`;
  return (
    <iframe
      ref={iframeRef}
      key={url}
      src={url}
      title="STARK interactive 3D yacht tour"
      className={className}
      allowFullScreen
      style={{ display: "block", width: "100%", height, border: 0, pointerEvents: background ? "none" : "auto" }}
    />
  );
}
