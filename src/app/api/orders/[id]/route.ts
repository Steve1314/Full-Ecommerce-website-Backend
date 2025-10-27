import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

/**
 * GET /api/orders/:id
 */
export async function GET(req: Request, { params }: Params) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId, role } = verifyToken<{ sub: string; role: string }>(token);

  const order = await prisma.order.findUnique({
    where: { id: params.id },
    include: {
      items: {
        include: {
          product: { select: { id: true, title: true, images: true } },
        },
      },
      payment: true,
      address: true,
      shipment: true,
    },
  });

  if (!order) return NextResponse.json(err("Order not found"), { status: 404 });
  if (order.userId !== userId && role !== "ADMIN") {
    return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  return NextResponse.json(ok(order));
}

/**
 * PATCH /api/orders/:id
 * Cancel my order (if still pending/processing)
 * Body: { action: "cancel" }
 */
export async function PATCH(req: Request, { params }: Params) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId, role } = verifyToken<{ sub: string; role: string }>(token);

  const { action } = await req.json();
  if (action !== "cancel") return NextResponse.json(err("Unsupported action"), { status: 400 });

  const order = await prisma.order.findUnique({ where: { id: params.id }, include: { items: true } });
  if (!order) return NextResponse.json(err("Order not found"), { status: 404 });
  if (order.userId !== userId && role !== "ADMIN") return NextResponse.json(err("Forbidden"), { status: 403 });

  if (!["PENDING", "PROCESSING"].includes(order.status)) {
    return NextResponse.json(err("Order cannot be cancelled"), { status: 400 });
  }

  // revert stock & mark cancelled
  const updated = await prisma.$transaction(async (tx) => {
    for (const it of order.items) {
      if (it.variantId) {
        const v = await tx.productVariant.findUnique({ where: { id: it.variantId } });
        if (v) {
          await tx.productVariant.update({
            where: { id: v.id },
            data: { stockQty: (v.stockQty ?? 0) + it.quantity, inStock: true },
          });
          await tx.inventoryMovement.create({
            data: { variantId: v.id, quantity: it.quantity, reason: "ORDER_CANCELLED", meta: { orderId: order.id, userId } },
          });
        }
      } else {
        const p = await tx.product.findUnique({ where: { id: it.productId } });
        if (p) {
          await tx.product.update({
            where: { id: p.id },
            data: { stockQty: (p.stockQty ?? 0) + it.quantity, inStock: true },
          });
          await tx.inventoryMovement.create({
            data: { productId: p.id, quantity: it.quantity, reason: "ORDER_CANCELLED", meta: { orderId: order.id, userId } },
          });
        }
      }
    }

    return tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
  });

  return NextResponse.json(ok(updated));
}
