import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { getBearer, verifyToken } from "@/lib/auth";
import { requireVendor } from "@/lib/vendorAuth";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * GET /api/shipments?orderId=&status=&vendor=true|false&page=&pageSize=
 * - Customer: lists my order shipments (if orderId omitted, all my orders' shipments)
 * - Vendor: ?vendor=true lists shipments for their products' orders
 * - Admin: everything
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId") || undefined;
  const status = searchParams.get("status") || undefined;
  const vendorScope = searchParams.get("vendor") === "true";

  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  let where: any = {};
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (!(asVendor instanceof Response) && vendorScope) {
      const vendor = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
      if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 400 });
      where.vendorId = vendor.id;
    } else {
      const token = getBearer(req as any);
      if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
      const { sub: userId } = verifyToken<{ sub: string }>(token);
      where = { order: { userId } };
    }
  }

  if (orderId) where.orderId = orderId;
  if (status) where.status = status;

  const [items, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: { order: { select: { id: true, userId: true, status: true } }, items: true, vendor: true },
    }),
    prisma.shipment.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

/**
 * POST /api/shipments
 * Vendor/Admin creates a shipment for an order:
 * Body: { orderId, items:[{ orderItemId, quantity }], carrier?, trackingNumber? }
 */
export async function POST(req: Request) {
  // vendor OR admin
  let vendorId: string | null = null;
  const asVendor = requireVendor(req as any);
  if (!(asVendor instanceof Response)) {
    const vendor = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 400 });
    vendorId = vendor.id;
  } else {
    const asAdmin = requireAdmin(req as any);
    if (asAdmin instanceof Response) return asAdmin as any;
  }

  const { orderId, items, carrier, trackingNumber } = await req.json();
  if (!orderId || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json(err("orderId and items required"), { status: 400 });
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return NextResponse.json(err("Order not found"), { status: 404 });

  const created = await prisma.shipment.create({
    data: {
      orderId,
      vendorId,
      carrier: carrier ?? null,
      trackingNumber: trackingNumber ?? null,
      status: "CREATED",
      items: {
        create: items.map((i: any) => ({ orderItemId: i.orderItemId, quantity: i.quantity })),
      },
    },
    include: { items: true },
  });

  return NextResponse.json(ok(created), { status: 201 });
}

/**
 * PATCH /api/shipments
 * Update status/tracking (Vendor/Admin)
 * Body: { id, status?, carrier?, trackingNumber?, shippedAt?, deliveredAt? }
 */
export async function PATCH(req: Request) {
  // vendor OR admin guard; vendor can only touch own shipment
  const body = await req.json();
  const { id } = body || {};
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  const s = await prisma.shipment.findUnique({ where: { id }, select: { vendorId: true } });
  if (!s) return NextResponse.json(err("Not found"), { status: 404 });

  const asVendor = requireVendor(req as any);
  if (!(asVendor instanceof Response)) {
    const vendor = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!vendor || s.vendorId !== vendor.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  } else {
    const asAdmin = requireAdmin(req as any);
    if (asAdmin instanceof Response) return asAdmin as any;
  }

  const updated = await prisma.shipment.update({
    where: { id },
    data: {
      status: body.status ?? undefined,
      carrier: body.carrier ?? undefined,
      trackingNumber: body.trackingNumber ?? undefined,
      shippedAt: body.shippedAt ? new Date(body.shippedAt) : undefined,
      deliveredAt: body.deliveredAt ? new Date(body.deliveredAt) : undefined,
      meta: body.meta ?? undefined,
    },
  });

  return NextResponse.json(ok(updated));
}
