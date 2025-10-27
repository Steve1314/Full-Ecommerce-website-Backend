import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

/** GET my cart */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: { user: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });

  // hydrate products
  const productIds = [...new Set(items.map(i => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, title: true, images: true, price: true, inStock: true, stockQty: true },
  });
  const byId = new Map(products.map(p => [p.id, p]));
  const enriched = items.map(i => ({ ...i, product: byId.get(i.productId) || null }));

  return NextResponse.json(ok(enriched));
}

/** POST add or increment cart item { productId, variantId?, quantity? } */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { productId, variantId, quantity = 1 } = await req.json();
  if (!productId) return NextResponse.json(err("productId required"), { status: 400 });

  const existing = await prisma.cartItem.findFirst({ where: { userId, productId, variantId: variantId ?? null } });
  const item = existing
    ? await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: existing.quantity + quantity } })
    : await prisma.cartItem.create({ data: { userId, productId, variantId: variantId ?? null, quantity } });

  await prisma.user.update({ where: { id: userId }, data: { cartCount: { increment: existing ? 0 : 1 } } }).catch(() => {});
  return NextResponse.json(ok(item), { status: 201 });
}

/** PATCH update qty { productId, variantId?, quantity } (set qty; if 0 -> delete) */
export async function PATCH(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { productId, variantId, quantity } = await req.json();
  if (!productId || typeof quantity !== "number") return NextResponse.json(err("productId & quantity required"), { status: 400 });

  const item = await prisma.cartItem.findFirst({ where: { userId, productId, variantId: variantId ?? null } });
  if (!item) return NextResponse.json(err("Item not found"), { status: 404 });

  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
    await prisma.user.update({ where: { id: userId }, data: { cartCount: { decrement: 1 } } }).catch(() => {});
    return NextResponse.json(ok({ deleted: true }));
  }

  const updated = await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
  return NextResponse.json(ok(updated));
}

/** DELETE remove item or clear cart. Body optional: { productId, variantId? } */
export async function DELETE(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const body = (await req.text()) ? await req.json() : {};
  if (body.productId) {
    const item = await prisma.cartItem.findFirst({ where: { userId, productId: body.productId, variantId: body.variantId ?? null } });
    if (!item) return NextResponse.json(ok({ deleted: false }));
    await prisma.cartItem.delete({ where: { id: item.id } });
    await prisma.user.update({ where: { id: userId }, data: { cartCount: { decrement: 1 } } }).catch(() => {});
    return NextResponse.json(ok({ deleted: true }));
  }

  // clear all
  const count = await prisma.cartItem.deleteMany({ where: { userId } });
  await prisma.user.update({ where: { id: userId }, data: { cartCount: 0 } }).catch(() => {});
  return NextResponse.json(ok({ cleared: count.count }));
}
