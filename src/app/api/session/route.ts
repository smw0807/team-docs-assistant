import { sampleSession } from "@/lib/demo";
import { apiError, privateJson } from "@/lib/errors";
import { getConnection } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const connection = await getConnection();
    if (!connection.connected) await sampleSession(true);
    return privateJson({ ...connection, mode: connection.connected ? "google" : "demo" });
  } catch (error) {
    return apiError(error);
  }
}
