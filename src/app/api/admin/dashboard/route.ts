import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const [users, vendors, products, orders, revenue] = await Promise.all([
    prisma.user.count(),
    prisma.vendor.count(),
    prisma.product.count({ where: { status: "Active" } }),
    prisma.order.count(),
    prisma.payment.aggregate({ _sum: { amount: true } }),
  ]);

  return NextResponse.json(ok({
    users, vendors, products, orders,
    grossRevenue: revenue._sum.amount ?? 0
  }));
}
