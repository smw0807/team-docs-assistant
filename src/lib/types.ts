export const FILE_KIND_LABELS = {
  doc: "Google 문서",
  pdf: "PDF",
  sheet: "스프레드시트",
  markdown: "Markdown",
} as const;

export type FileKind = keyof typeof FILE_KIND_LABELS;

export type DriveFile = {
  id: string;
  name: string;
  kind: FileKind;
  modifiedTime: string;
  canEdit: boolean;
  webViewLink?: string;
  lastModifiedBy?: string;
};

export type DocumentParagraph = {
  key: string;
  text: string;
  editable: boolean;
  style?: "heading";
};

export type EditableDocument = {
  revision: string;
  paragraphs: DocumentParagraph[];
};

export type ParagraphEdit = Pick<DocumentParagraph, "key" | "text">;

export type ExcerptAnchor = {
  section: number;
  start: number;
  end: number;
  digest: string;
};

export type ExcerptSearchResult = {
  mode: "demo" | "google";
  sources: {
    file: DriveFile;
    excerpts: { text: string; location: string; anchor: ExcerptAnchor }[];
  }[];
  partial: boolean;
};
