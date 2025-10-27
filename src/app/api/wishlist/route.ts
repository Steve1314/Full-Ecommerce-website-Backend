// app/api/wishlist/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err, getPagination } from "@/lib/utils";

/** GET my wishlist */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { searchParams } = new URL(req.url);
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const rows = await prisma.wishlist.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip,
    take,
  });

  const ids = rows.map(r => r.productId);
  const products = ids.length
    ? await prisma.product.findMany({
        where: { id: { in: ids } },
        select: { id: true, title: true, images: true, price: true, inStock: true, rating: true },
      })
    : [];

  const byId = new Map(products.map(p => [p.id, p]));
  const items = rows.map(r => ({ ...r, product: byId.get(r.productId) || null }));

  return NextResponse.json(ok({ items, total: items.length, page, pageSize }));
}

/** POST toggle add/remove { productId } */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { productId } = await req.json();
  if (!productId) return NextResponse.json(err("productId required"), { status: 400 });

  const found = await prisma.wishlist.findFirst({ where: { userId, productId } });
  if (found) {
    await prisma.wishlist.delete({ where: { id: found.id } });
    await prisma.user.update({ where: { id: userId }, data: { wishlistCount: { decrement: 1 } } }).catch(() => {});
    return NextResponse.json(ok({ removed: true }));
  }

  const created = await prisma.wishlist.create({ data: { userId, productId } });
  await prisma.user.update({ where: { id: userId }, data: { wishlistCount: { increment: 1 } } }).catch(() => {});
  return NextResponse.json(ok(created), { status: 201 });
}

/** DELETE remove one or clear all. Body optional: { productId } */
export async function DELETE(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const body = (await req.text()) ? await req.json() : {};
  if (body.productId) {
    const row = await prisma.wishlist.findFirst({ where: { userId, productId: body.productId } });
    if (!row) return NextResponse.json(ok({ removed: false }));
    await prisma.wishlist.delete({ where: { id: row.id } });
    await prisma.user.update({ where: { id: userId }, data: { wishlistCount: { decrement: 1 } } }).catch(() => {});
    return NextResponse.json(ok({ removed: true }));
  }

  const res = await prisma.wishlist.deleteMany({ where: { userId } });
  await prisma.user.update({ where: { id: userId }, data: { wishlistCount: 0 } }).catch(() => {});
  return NextResponse.json(ok({ cleared: res.count }));
}
