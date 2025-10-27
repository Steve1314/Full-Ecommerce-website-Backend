import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err, getPagination } from "@/lib/utils";

/**
 * GET /api/orders
 * Returns the current user's orders (paginated)
 * Query: ?page=1&pageSize=20
 */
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
      skip,
      take,
      include: {
        items: {
          include: {
            product: { select: { id: true, title: true, images: true, price: true } },
          },
        },
        payment: true,
        address: true,
        shipment: true,
      },
    }),
    prisma.order.count({ where: { userId } }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

/**
 * POST /api/orders
 * Create an order for the current user.
 * Body:
 * {
 *   items?: [{ productId: string, variantId?: string, quantity: number }], // optional; if omitted, uses user's cart
 *   addressId: string,
 *   couponCode?: string
 * }
 */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string; role: string }>(token);

  const body = await req.json();
  const addressId: string | undefined = body.addressId;
  const couponCode: string | undefined = body.couponCode || undefined;
  let items: Array<{ productId: string; variantId?: string | null; quantity: number }> = body.items || [];

  if (!addressId) return NextResponse.json(err("addressId required"), { status: 400 });

  // If no items provided, use cart
  if (!Array.isArray(items) || items.length === 0) {
    const cart = await prisma.cartItem.findMany({ where: { userId } });
    if (cart.length === 0) return NextResponse.json(err("Cart is empty"), { status: 400 });
    items = cart.map((c) => ({ productId: c.productId, variantId: c.variantId ?? undefined, quantity: c.quantity }));
  }

  // Fetch products/variants & compute subtotal
  const productIds = [...new Set(items.map((i) => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, price: true, inStock: true, stockQty: true, vendorId: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  // Optional: variant stocks
  const variantIds = [...new Set(items.map((i) => i.variantId).filter(Boolean))] as string[];
  const variants = variantIds.length
    ? await prisma.productVariant.findMany({
        where: { id: { in: variantIds } },
        select: { id: true, productId: true, price: true, inStock: true, stockQty: true },
      })
    : [];
  const variantMap = new Map(variants.map((v) => [v.id, v]));

  // Validate and price
  let subtotal = 0;
  for (const it of items) {
    const prod = productMap.get(it.productId);
    if (!prod) return NextResponse.json(err("Product not found"), { status: 404 });

    const price = it.variantId ? variantMap.get(it.variantId!)?.price ?? prod.price : prod.price;
    if (it.variantId) {
      const v = variantMap.get(it.variantId!);
      if (!v) return NextResponse.json(err("Variant not found"), { status: 404 });
      if (!v.inStock || (v.stockQty ?? 0) < it.quantity) {
        return NextResponse.json(err("Variant out of stock"), { status: 400 });
      }
    } else {
      if (!prod.inStock || (prod.stockQty ?? 0) < it.quantity) {
        return NextResponse.json(err("Product out of stock"), { status: 400 });
      }
    }
    subtotal += price * it.quantity;
  }

  // Coupon validation (if any)
  let discount = 0;
  let couponId: string | null = null;
  if (couponCode) {
    const now = new Date();
    const coupon = await prisma.coupon.findUnique({ where: { code: couponCode } });
    if (!coupon || !coupon.active) return NextResponse.json(err("Invalid coupon"), { status: 400 });
    if (coupon.startsAt && coupon.startsAt > now) return NextResponse.json(err("Coupon not started"), { status: 400 });
    if (coupon.endsAt && coupon.endsAt < now) return NextResponse.json(err("Coupon expired"), { status: 400 });

    // global limit
    if (coupon.usageLimit != null) {
      const used = await prisma.couponRedemption.count({ where: { couponId: coupon.id } });
      if (used >= coupon.usageLimit) return NextResponse.json(err("Coupon usage limit reached"), { status: 400 });
    }
    // per-user limit
    if (coupon.perUserLimit != null) {
      const used = await prisma.couponRedemption.count({ where: { couponId: coupon.id, userId } });
      if (used >= coupon.perUserLimit) return NextResponse.json(err("Per-user limit reached"), { status: 400 });
    }

    if (coupon.minPurchase && subtotal < coupon.minPurchase) {
      return NextResponse.json(err(`Minimum purchase ${coupon.minPurchase} required`), { status: 400 });
    }

    if (coupon.type === "PERCENT") discount = (subtotal * coupon.value) / 100;
    else discount = coupon.value;

    if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);
    couponId = coupon.id;
  }

  const totalAmount = Math.max(0, subtotal - discount);

  // Create order in a transaction: update stock, create order & items, clear cart, record coupon redemption
  const created = await prisma.$transaction(async (tx) => {
    // Update stock & inventory movements
    for (const it of items) {
      if (it.variantId) {
        const v = variantMap.get(it.variantId!)!;
        await tx.productVariant.update({
          where: { id: v.id },
          data: { stockQty: (v.stockQty ?? 0) - it.quantity, inStock: (v.stockQty ?? 0) - it.quantity > 0 },
        });
        await tx.inventoryMovement.create({
          data: { variantId: v.id, quantity: -it.quantity, reason: "ORDER_PLACED", meta: { userId } },
        });
      } else {
        const p = productMap.get(it.productId)!;
        await tx.product.update({
          where: { id: p.id },
          data: { stockQty: (p.stockQty ?? 0) - it.quantity, inStock: (p.stockQty ?? 0) - it.quantity > 0 },
        });
        await tx.inventoryMovement.create({
          data: { productId: p.id, quantity: -it.quantity, reason: "ORDER_PLACED", meta: { userId } },
        });
      }
    }

    // Create order
    const order = await tx.order.create({
      data: {
        userId,
        totalAmount,
        discount,
        addressId,
        status: "PENDING",
        couponCode: couponCode ?? null,
        items: {
          create: items.map((it) => ({
            productId: it.productId,
            variantId: it.variantId ?? null,
            quantity: it.quantity,
            price: it.variantId ? variantMap.get(it.variantId!)?.price ?? 0 : productMap.get(it.productId)!.price,
          })),
        },
      },
      include: { items: true },
    });

    // Record coupon redemption
    if (couponId) {
      await tx.couponRedemption.create({
        data: { couponId, userId, orderId: order.id },
      });
    }

    // Clear cart lines for these products
    await tx.cartItem.deleteMany({
      where: {
        userId,
        OR: items.map((i) => ({ productId: i.productId, variantId: i.variantId ?? undefined })),
      } as any,
    });

    return order;
  });

  return NextResponse.json(ok(created), { status: 201 });
}
