import { NextResponse } from "next/server";
import { replaceClosetProduct } from "@/lib/closet-lookup";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Your account is not connected." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { pageUrl?: unknown } | null;
  const pageUrl = typeof body?.pageUrl === "string" ? body.pageUrl.trim() : "";
  if (!pageUrl) return NextResponse.json({ error: "Choose a product." }, { status: 400 });

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  try {
    await replaceClosetProduct(id, token, pageUrl);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't update that item.";
    const status = message === "That item is not in the closet." ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
