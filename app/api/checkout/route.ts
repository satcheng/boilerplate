import { NextResponse } from "next/server";
import { getCurrentUser } from "@/modules/auth";
import { startCheckout } from "@/modules/billing";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/auth/login`, 303);
  }

  const formData = await request.formData();
  const priceId = formData.get("priceId");

  if (typeof priceId !== "string" || !priceId) {
    return new Response("Missing priceId", { status: 400 });
  }

  const result = await startCheckout(user, priceId, origin);
  if ("error" in result) {
    return new Response(result.error, { status: 400 });
  }

  return NextResponse.redirect(result.url, 303);
}
