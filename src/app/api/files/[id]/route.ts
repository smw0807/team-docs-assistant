import { getSample } from "@/lib/demo";
import { apiError, privateJson } from "@/lib/errors";
import { getConnection, getGoogleFile } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { connected } = await getConnection();
    const file = connected ? await getGoogleFile(id) : await getSample(id);
    return privateJson({ file, mode: connected ? "google" : "demo" });
  } catch (error) {
    return apiError(error);
  }
}
