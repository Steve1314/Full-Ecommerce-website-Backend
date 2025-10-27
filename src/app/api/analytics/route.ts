import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/utils";

// GET /api/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD&top=5
// Public, read-only dashboard data for the storefront (no PII)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 30 * 864e5);
  const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();
  const top = Math.max(1, Math.min(20, Number(searchParams.get("top") || 5)));

  // ----- basic counts (overall) -----
  const [productsTotal, vendorsTotal, usersTotal] = await Promise.all([
    prisma.product.count({}),
    prisma.vendor.count({}),
    prisma.user.count({}),
  ]);

  // ----- sales KPIs in range -----
  const [ordersCount, paymentsAgg] = await Promise.all([
    prisma.order.count({ where: { createdAt: { gte: from, lte: to } } }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { createdAt: { gte: from, lte: to } },
    }),
  ]);
  const grossRevenue = paymentsAgg._sum.amount ?? 0;

  // ----- revenue timeseries (client can bucket by day) -----
  const payments = await prisma.payment.findMany({
    where: { createdAt: { gte: from, lte: to } },
    select: { amount: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  // ----- top products by quantity sold in range -----
  const rangeItems = await prisma.orderItem.findMany({
    where: { order: { createdAt: { gte: from, lte: to } } } as any,
    select: { productId: true, quantity: true },
  });

  const qtyByProduct = new Map<string, number>();
  for (const it of rangeItems) {
    qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + it.quantity);
  }
  const topProductIds = [...qtyByProduct.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([id]) => id);

  const topProductsMeta = topProductIds.length
    ? await prisma.product.findMany({
        where: { id: { in: topProductIds } },
        select: { id: true, title: true, images: true, price: true, categoryId: true },
      })
    : [];

  const topProducts = topProductsMeta
    .map((p) => ({ ...p, soldQty: qtyByProduct.get(p.id) || 0 }))
    // keep order consistent with soldQty
    .sort((a, b) => (b.soldQty || 0) - (a.soldQty || 0));

  // ----- top categories by quantity sold in range -----
  // Build category qty by walking product metadata
  const categoryQty: Record<string, number> = {};
  for (const tp of topProductsMeta) {
    if (!tp.categoryId) continue;
    const add = qtyByProduct.get(tp.id) || 0;
    categoryQty[tp.categoryId] = (categoryQty[tp.categoryId] || 0) + add;
  }
  const catIds = Object.keys(categoryQty)
    .sort((a, b) => (categoryQty[b] || 0) - (categoryQty[a] || 0))
    .slice(0, top);

  const categoriesMeta = catIds.length
    ? await prisma.category.findMany({ where: { id: { in: catIds } }, select: { id: true, name: true, image: true } })
    : [];

  const topCategories = categoriesMeta
    .map((c) => ({ ...c, soldQty: categoryQty[c.id] || 0 }))
    .sort((a, b) => (b.soldQty || 0) - (a.soldQty || 0));

  // ----- basic engagement (EventLog) -----
  const events = await prisma.eventLog.findMany({
    where: { createdAt: { gte: from, lte: to } },
    select: { type: true, createdAt: true },
  });
  const eventsByType: Record<string, number> = {};
  for (const ev of events) eventsByType[ev.type] = (eventsByType[ev.type] || 0) + 1;

  return NextResponse.json(
    ok({
      range: { from, to },
      totals: { products: productsTotal, vendors: vendorsTotal, users: usersTotal },
      sales: { orders: ordersCount, grossRevenue, payments }, // payments includes timeseries points
      topProducts,
      topCategories,
      activity: { byType: eventsByType },
    })
  );
}
