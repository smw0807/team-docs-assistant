import { DocumentScreen } from "@/components/document/document-screen";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DocumentScreen key={id} id={id} editing={false} />;
}
