import type { ComponentPropsWithoutRef } from "react";

export function MarkdownLink({ href, id, children }: ComponentPropsWithoutRef<"a">) {
  if (href?.startsWith("#")) {
    return <a href={href} id={id}>{children}</a>;
  }
  if (href && /^(https?:\/\/|mailto:)/i.test(href)) {
    return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
  }
  return <span>{children}</span>;
}
