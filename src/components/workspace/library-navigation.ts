import { FILE_KIND_LABELS, type FileKind } from "@/lib/types";

export const fileKinds = Object.keys(FILE_KIND_LABELS) as FileKind[];

export function libraryLink(kind?: FileKind) {
  return kind ? "/?view=library&kind=" + kind : "/?view=library";
}
