export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export function apiError(error: unknown): Response {
  const expected = error instanceof HttpError;
  if (!expected) {
    // The upstream message may contain a document or credentials.
    console.error("Document request failed.", error instanceof Error ? error.name : "Unknown error");
  }
  return Response.json(
    { error: expected ? error.message : "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." },
    { status: expected ? error.status : 500, headers: privateHeaders },
  );
}

export function privateJson(value: unknown): Response {
  return Response.json(value, { headers: privateHeaders });
}
