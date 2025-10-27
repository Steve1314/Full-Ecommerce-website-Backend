import { NextResponse } from "next/server";
import { ok } from "@/lib/utils";

export async function POST() {
  const res = NextResponse.json(ok({ loggedOut: true }));
  // expire the cookie
  res.headers.append(
    "Set-Cookie",
    `token=; Path=/; HttpOnly; Secure=${process.env.NODE_ENV !== "development"}; SameSite=Strict; Max-Age=0`
  );
  return res;
}
