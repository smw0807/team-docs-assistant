import { NextResponse } from "next/server";
import { clearLogin } from "@/lib/google/session";

export async function POST(request: Request) {
  const home = new URL("/", process.env.APP_URL || request.url);
  if (request.headers.get("origin") !== home.origin) {
    return NextResponse.json({ error: "요청 출처를 확인할 수 없습니다." }, { status: 403 });
  }
  await clearLogin();
  return NextResponse.redirect(home, { status: 303, headers: { "Cache-Control": "no-store" } });
}
