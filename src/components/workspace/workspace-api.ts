export type Session = {
  configured: boolean;
  connected: boolean;
  email?: string;
  mode: "demo" | "google";
};

export async function readJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  const data = await response.json().catch(() => null);
  if (!response.ok || data == null)
    throw new Error(
      data?.error || "문서를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  return data as T;
}
