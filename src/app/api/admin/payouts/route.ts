import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const items = await prisma.payout.findMany({
    orderBy: { createdAt: "desc" },
    include: { vendor: { select: { id: true, storeName: true } } }
  });
  return NextResponse.json(ok(items));
}

export async function POST(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { vendorId, amount, method, period, status = "Pending" } = await req.json();
  if (!vendorId || !amount) return NextResponse.json(err("vendorId & amount required"), { status: 400 });

  const created = await prisma.payout.create({ data: { vendorId, amount, method, period, status } });
  return NextResponse.json(ok(created), { status: 201 });
}
