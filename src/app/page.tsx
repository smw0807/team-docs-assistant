import { Workspace } from "@/components/workspace/workspace";
import { FILE_KIND_LABELS, type FileKind } from "@/lib/types";

type Query = Record<string, string | string[] | undefined>;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 300) : "";
  const kind =
    typeof params.kind === "string" && Object.hasOwn(FILE_KIND_LABELS, params.kind)
      ? (params.kind as FileKind)
      : undefined;
  return (
    <Workspace
      query={query}
      library={params.view === "library"}
      kind={kind}
      authError={
        typeof params.authError === "string" ? params.authError : undefined
      }
    />
  );
}
