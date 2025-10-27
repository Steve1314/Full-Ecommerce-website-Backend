import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";

/**
 * GET /api/vendors/analytics?days=30
 * Returns: { daily: [{date, revenue, items}], topProducts: [{productId,title,qty,revenue}] }
 */
export async function GET(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const { searchParams } = new URL(req.url);
  const days = Math.max(1, Math.min(90, Number(searchParams.get("days") || 30)));

  const since = new Date();
  since.setDate(since.getDate() - days);

  const orders = await prisma.order.findMany({
    where: { items: { some: { product: { vendorId: vendor.id } } }, createdAt: { gte: since } },
    include: { items: { include: { product: true } } },
    orderBy: { createdAt: "asc" },
  });

  // aggregate in memory
  const dailyMap = new Map<string, { revenue: number; items: number }>();
  const productMap = new Map<string, { title: string; qty: number; revenue: number }>();

  for (const o of orders) {
    const d = o.createdAt.toISOString().slice(0, 10);
    if (!dailyMap.has(d)) dailyMap.set(d, { revenue: 0, items: 0 });

    for (const it of o.items) {
      if (it.product.vendorId !== vendor.id) continue;
      const rev = it.price * it.quantity;

      const day = dailyMap.get(d)!;
      day.revenue += rev;
      day.items += it.quantity;

      const key = it.productId;
      const curr = productMap.get(key) || { title: it.product.title, qty: 0, revenue: 0 };
      curr.qty += it.quantity;
      curr.revenue += rev;
      productMap.set(key, curr);
    }
  }

  const daily = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({ date, ...v }));

  const topProducts = [...productMap.entries()]
    .map(([productId, v]) => ({ productId, ...v }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  return NextResponse.json(ok({ daily, topProducts }));
}
