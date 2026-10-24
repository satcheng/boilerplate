import { NextResponse } from "next/server";
import { getCurrentUser } from "@/modules/auth";
import { openCustomerPortal } from "@/modules/billing";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/auth/login`, 303);
  }

  const url = await openCustomerPortal(origin);

  return NextResponse.redirect(url ?? `${origin}/protected`, 303);
}
