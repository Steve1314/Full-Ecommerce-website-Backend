import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err, getPagination } from "@/lib/utils";

/** GET my orders (same as /api/orders GET but namespaced) */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { searchParams } = new URL(req.url);
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip, take,
      include: {
        items: { include: { product: { select: { id: true, title: true, images: true } } } },
        payment: true, shipment: true,
      },
    }),
    prisma.order.count({ where: { userId } }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}
