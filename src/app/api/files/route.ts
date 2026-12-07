import { listSamples } from "@/lib/demo";
import { apiError, HttpError, privateJson } from "@/lib/errors";
import { getConnection, listGoogleFiles } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const query = (params.get("q") ?? "").trim();
    const token = params.get("pageToken") || undefined;
    if (query.length > 500 || (token && token.length > 4096)) {
      throw new HttpError(400, "검색어나 페이지 값이 너무 깁니다.");
    }
    const { connected } = await getConnection();
    if (connected) return privateJson({ ...await listGoogleFiles(query, token), mode: "google" });
    if (token) throw new HttpError(400, "샘플 문서의 페이지가 유효하지 않습니다.");
    return privateJson({ ...await listSamples(query), mode: "demo" });
  } catch (error) {
    return apiError(error);
  }
}
