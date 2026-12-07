import { getSample, previewSample } from "@/lib/demo";
import { apiError, privateHeaders } from "@/lib/errors";
import { getConnection, googlePreview } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { connected } = await getConnection();
    if (connected) return await googlePreview(id);
    const file = await getSample(id);
    return new Response(new Uint8Array(await previewSample(id)), {
      headers: {
        ...privateHeaders, "Content-Type": file.kind === "markdown" ? "text/plain; charset=utf-8" : "application/pdf",
        "Content-Disposition": "inline",
        "X-Frame-Options": "SAMEORIGIN",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
