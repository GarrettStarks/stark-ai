import { NextResponse } from "next/server";
import { searchClosetProducts } from "@/lib/closet-lookup";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Your account is not connected." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  const link = /^https?:\/\//i.test(query) || /^(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(query);
  if (link ? query.length > 2000 : query.length < 2 || query.length > 200) {
    return NextResponse.json({ error: link ? "That link is too long." : "Enter a product name or paste a link." }, { status: 400 });
  }

  try {
    const results = await searchClosetProducts(query);
    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "The search could not run.";
    const known = message.startsWith("Couldn't") || message.startsWith("That product link");
    return NextResponse.json({ error: known ? message : "The search could not run." }, { status: known ? 400 : 500 });
  }
}
