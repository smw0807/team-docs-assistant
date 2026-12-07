import type { ComponentPropsWithoutRef } from "react";

export function MarkdownImageAlt({ alt }: ComponentPropsWithoutRef<"img">) {
  return <span className="doc-image-alt">{alt || "이미지"}</span>;
}
