import { NextResponse } from "next/server";
import { HttpError } from "@/lib/errors";
import { startLogin } from "@/lib/google/session";

export async function GET(request: Request) {
  try {
    return NextResponse.redirect(await startLogin(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const url = new URL("/", request.url);
    url.searchParams.set("authError", error instanceof HttpError ? error.message : "Google 연결을 시작할 수 없습니다.");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
  }
}
