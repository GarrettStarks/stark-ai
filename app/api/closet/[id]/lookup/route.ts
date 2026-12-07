import { after } from "next/server";
import { NextResponse } from "next/server";
import { lookupClosetProduct } from "@/lib/closet-lookup";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const STALE_MS = 2 * 60 * 1000;

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Your account is not connected." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { data: row, error } = await supabase
    .from("closet_items")
    .select("lookup_status, lookup_started_at")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!row) return NextResponse.json({ error: "That item is not in the closet." }, { status: 404 });

  const started = row.lookup_started_at ? Date.parse(row.lookup_started_at) : 0;
  const stale = !started || Date.now() - started > STALE_MS;
  const retry = row.lookup_status === "failed" || row.lookup_status === "not_found" || (row.lookup_status === "processing" && stale);
  if (!retry) return NextResponse.json({ ok: true });

  const reset = await supabase
    .from("closet_items")
    .update({ lookup_status: "processing", lookup_started_at: null, status: "processing" })
    .eq("id", id)
    .eq("lookup_status", row.lookup_status);
  if (reset.error) return NextResponse.json({ error: reset.error.message }, { status: 500 });

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  after(() => lookupClosetProduct(id, token));
  return NextResponse.json({ ok: true });
}
