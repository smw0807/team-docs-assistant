import { listSamples, readSampleExcerptSource } from "@/lib/demo";
import { apiError, HttpError, privateJson } from "@/lib/errors";
import { selectExcerpts } from "@/lib/excerpts";
import { listGoogleExcerptCandidates } from "@/lib/google/drive";
import { readGoogleExcerptSource } from "@/lib/google/excerpt-source";
import { getConnection } from "@/lib/google/session";
import { parseSearch } from "@/lib/search";
import type { ExcerptSearchResult } from "@/lib/types";

export const dynamic = "force-dynamic";

// 현재 계정에서 읽을 수 있는 원문을 검색하고 관련 구절과 뷰어 출처를 반환한다.
export const GET = async (request: Request): Promise<Response> => {
  try {
    const query = new URL(request.url).searchParams.get("q")?.trim();
    if (!query || query.length > 500) throw new HttpError(400, "질문을 1~500자로 입력해 주세요.");
    const search = parseSearch(query);
    const { connected } = await getConnection();
    const result: ExcerptSearchResult = { mode: connected ? "google" : "demo", sources: [], partial: false };
    if (!search.terms.length) return privateJson(result);

    const candidates = connected
      ? await listGoogleExcerptCandidates(search)
      : { ...await listSamples({ ...search, terms: [] }), partial: false };
    result.partial = candidates.partial;
    const readSource = connected ? readGoogleExcerptSource : readSampleExcerptSource;
    const ranked: (ExcerptSearchResult["sources"][number] & { score: number })[] = [];
    let readCount = 0;
    let upstreamError: HttpError | undefined;
    const batchSize = 3;
    for (let start = 0; start < candidates.files.length; start += batchSize) {
      request.signal.throwIfAborted();
      const batch = candidates.files.slice(start, start + batchSize);
      const reads = await Promise.allSettled(batch.map(file => readSource(file.id)));
      for (const [index, read] of reads.entries()) {
        if (read.status === "rejected") {
          const error: unknown = read.reason;
          if (!(error instanceof HttpError) || error.status === 401 || error.status === 429) throw error;
          if (error.status >= 500) upstreamError = error;
          result.partial = true;
          continue;
        }
        readCount++;
        if (!read.value.length) result.partial = true;
        const file = batch[index];
        const matches = selectExcerpts(search.terms, read.value, file.name);
        if (matches.length) ranked.push({
          file, score: matches[0].score,
          excerpts: matches.map(({ text, location, anchor }) => ({ text, location, anchor })),
        });
      }
    }
    if (!readCount && upstreamError) throw upstreamError;
    ranked.sort((a, b) => b.score - a.score);
    result.sources = ranked.slice(0, 5).map(({ file, excerpts }) => ({ file, excerpts }));
    return privateJson(result);
  } catch (error) {
    return apiError(error);
  }
};
