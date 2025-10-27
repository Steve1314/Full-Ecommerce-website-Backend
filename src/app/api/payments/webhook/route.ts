import { NextResponse } from "next/server";

export async function POST(req: Request) {
  // Handle payment gateway webhook (Stripe/Razorpay).
  return NextResponse.json({ ok: true, route: "/api/payments/webhook", method: "POST" });
}
