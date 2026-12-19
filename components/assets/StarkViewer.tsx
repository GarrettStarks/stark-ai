"use client";

import type { CSSProperties } from "react";

type StarkViewerProps = {
  src?: string;
  initialView?: "interior" | "exterior";
  className?: string;
  height?: CSSProperties["height"];
};

export function StarkViewer({
  src = "/models/stark/viewer.html",
  initialView = "interior",
  className,
  height = "100%",
}: StarkViewerProps) {
  const url = src.split("#")[0] + (initialView === "exterior" ? "#exterior" : "");
  return (
    <iframe
      key={url}
      src={url}
      title="STARK interactive 3D yacht tour"
      className={className}
      allowFullScreen
      style={{ display: "block", width: "100%", height, border: 0 }}
    />
  );
}
