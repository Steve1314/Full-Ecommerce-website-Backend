import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err, getPagination } from "@/lib/utils";

/** GET my recently viewed products */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { searchParams } = new URL(req.url);
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const rows = await prisma.recentlyViewed.findMany({
    where: { userId },
    orderBy: { viewedAt: "desc" },
    skip, take,
  });

  const ids = [...new Set(rows.map(r => r.productId))];
  const products = ids.length
    ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, images: true, price: true } })
    : [];

  const byId = new Map(products.map(p => [p.id, p]));
  const items = rows.map(r => ({ ...r, product: byId.get(r.productId) || null }));

  return NextResponse.json(ok({ items, total: items.length, page, pageSize }));
}

/** POST add a view { productId } */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { productId } = await req.json();
  if (!productId) return NextResponse.json(err("productId required"), { status: 400 });

  // upsert last-viewed
  const created = await prisma.recentlyViewed.create({
    data: { userId, productId, viewedAt: new Date() },
  });

  // optional analytics ping
  await prisma.eventLog.create({ data: { userId, type: "VIEW_PRODUCT", meta: { productId } } }).catch(() => {});
  return NextResponse.json(ok(created), { status: 201 });
}

/** DELETE clear all */
export async function DELETE(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const res = await prisma.recentlyViewed.deleteMany({ where: { userId } });
  return NextResponse.json(ok({ cleared: res.count }));
}
