import { NextResponse } from "next/server";
import { HttpError } from "@/lib/errors";
import { completeLogin } from "@/lib/google/session";

export async function GET(request: Request) {
  const url = new URL("/", process.env.APP_URL || request.url);
  try {
    await completeLogin(new URL(request.url).searchParams);
  } catch (error) {
    url.searchParams.set("authError", error instanceof HttpError ? error.message : "Google에 연결할 수 없습니다. 다시 시도해 주세요.");
  }
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
