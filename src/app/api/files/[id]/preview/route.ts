import { getSample, previewSample } from "@/lib/demo";
import { apiError, HttpError, privateHeaders, privateJson } from "@/lib/errors";
import { getConnection, googlePreview } from "@/lib/google";
import { readGoogleTextPreview } from "@/lib/google/excerpt-source";

export const dynamic = "force-dynamic";

// 현재 세션이 열람할 수 있는 파일을 기본 미리보기 또는 발췌용 문서·시트 원문으로 제공한다.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { connected } = await getConnection();
    if (new URL(request.url).searchParams.get("format") === "source") {
      if (!connected) throw new HttpError(401, "드라이브 연결 상태를 확인하고 문서를 다시 열어 주세요.");
      return privateJson(await readGoogleTextPreview(id));
    }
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
