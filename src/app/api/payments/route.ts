import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ ok: true, route: "/api/payments", method: "GET" });
}

export async function POST(req: Request) {
  return NextResponse.json({ ok: true, route: "/api/payments", method: "POST" });
}

export async function PATCH(req: Request) {
  return NextResponse.json({ ok: true, route: "/api/payments", method: "PATCH" });
}

export async function DELETE(req: Request) {
  return NextResponse.json({ ok: true, route: "/api/payments", method: "DELETE" });
}
