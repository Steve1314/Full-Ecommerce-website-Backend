import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";

export async function GET(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const since = new Date();
  since.setDate(since.getDate() - 30);

  const [products, orders, shipments, payouts] = await Promise.all([
    prisma.product.count({ where: { vendorId: vendor.id } }),
    prisma.order.count({ where: { items: { some: { product: { vendorId: vendor.id } } }, createdAt: { gte: since } } }),
    prisma.shipment.count({ where: { vendorId: vendor.id, createdAt: { gte: since } } }),
    prisma.payout.aggregate({ where: { vendorId: vendor.id, status: "Completed" }, _sum: { amount: true } }),
  ]);

  return NextResponse.json(ok({
    products,
    ordersLast30d: orders,
    shipmentsLast30d: shipments,
    payoutsTotal: payouts._sum.amount ?? 0,
  }));
}
