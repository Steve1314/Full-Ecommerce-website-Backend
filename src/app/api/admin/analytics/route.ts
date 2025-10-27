import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok } from "@/lib/utils";

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&limitTop=5
export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 30 * 864e5);
  const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();
  const limitTop = Math.max(1, Math.min(20, Number(searchParams.get("limitTop") || 5)));

  // revenue (sum of payments) grouped by day (client can aggregate further)
  const payments = await prisma.payment.findMany({
    where: { createdAt: { gte: from, lte: to } },
    select: { amount: true, createdAt: true }
  });

  // new users count
  const newUsers = await prisma.user.count({ where: { createdAt: { gte: from, lte: to } } });

  // top products by items sold
  const items = await prisma.orderItem.findMany({
    where: { order: { createdAt: { gte: from, lte: to } } } as any,
    select: { productId: true, quantity: true },
  });

  const qtyByProduct = new Map<string, number>();
  for (const it of items) {
    qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + it.quantity);
  }
  const topIds = [...qtyByProduct.entries()].sort((a, b) => b[1] - a[1]).slice(0, limitTop).map(([id]) => id);

  const topProducts = topIds.length
    ? await prisma.product.findMany({ where: { id: { in: topIds } }, select: { id: true, title: true, images: true } })
    : [];

  const top = topProducts.map((p) => ({ ...p, soldQty: qtyByProduct.get(p.id) || 0 }));

  return NextResponse.json(ok({ range: { from, to }, payments, newUsers, topProducts: top }));
}
