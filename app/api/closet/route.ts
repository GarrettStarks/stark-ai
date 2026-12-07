import { after } from "next/server";
import { NextResponse } from "next/server";
import { lookupClosetProduct } from "@/lib/closet-lookup";
import { CLOSET_BUCKET, WEARERS } from "@/lib/closet";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Your account is not connected." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const form = await request.formData();
  const wearer = form.get("wearer");
  const photo = form.get("photo");
  if (typeof wearer !== "string" || !WEARERS.includes(wearer as (typeof WEARERS)[number])) {
    return NextResponse.json({ error: "Choose whose item this is." }, { status: 400 });
  }
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 8_000_000 || !photo.type.startsWith("image/")) {
    return NextResponse.json({ error: "Choose a photo of one item." }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const path = `${id}/original.jpg`;
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const uploaded = await supabase.storage.from(CLOSET_BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
  if (uploaded.error) return NextResponse.json({ error: uploaded.error.message }, { status: 500 });

  const inserted = await supabase.from("closet_items").insert({
    id,
    owner_user_id: user.id,
    belongs_to: wearer,
    name: "New item",
    status: "processing",
    lookup_status: "processing",
    photo_url: path,
    source_photo_url: path,
  });
  if (inserted.error) {
    await supabase.storage.from(CLOSET_BUCKET).remove([path]);
    return NextResponse.json({ error: inserted.error.message }, { status: 500 });
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    await supabase.from("closet_items").update({ lookup_status: "failed" }).eq("id", id);
  } else {
    after(() => lookupClosetProduct(id, token));
  }
  return NextResponse.json({ id });
}
