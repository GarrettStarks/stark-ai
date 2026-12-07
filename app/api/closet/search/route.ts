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
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json({ error: "Enter the brand or the product name." }, { status: 400 });
  }

  try {
    const results = await searchClosetProducts(query);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "The search could not run." }, { status: 500 });
  }
}
