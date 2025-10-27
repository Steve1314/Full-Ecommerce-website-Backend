import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(ok(coupons));
}

export async function POST(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const data = await req.json();
  try {
    const created = await prisma.coupon.create({ data });
    return NextResponse.json(ok(created), { status: 201 });
  } catch (e: any) {
    return NextResponse.json(err(e?.message || "Create failed"), { status: 400 });
  }
}
