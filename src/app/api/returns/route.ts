import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { getBearer, verifyToken } from "@/lib/auth";
import { requireAdmin } from "@/lib/adminAuth";
import { requireVendor } from "@/lib/vendorAuth";

/**
 * GET /api/returns
 * Customer: lists my return requests
 * Admin: ?all=true lists all; Vendor: ?vendor=true lists for their orders
 * Optional query: ?status=REQUESTED|APPROVED|... & ?page=&pageSize=
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const wantAll = searchParams.get("all") === "true";
  const wantVendor = searchParams.get("vendor") === "true";

  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  // default: customer scope
  let scope: any = {};
  let authRole: "CUSTOMER" | "ADMIN" | "VENDOR" = "CUSTOMER";

  // try roles in order: admin > vendor > customer
  const asAdmin = requireAdmin(req as any);
  if (!(asAdmin instanceof Response)) {
    authRole = "ADMIN";
    if (!wantAll && !wantVendor) scope = { userId: (asAdmin as any).sub };
  } else {
    const asVendor = requireVendor(req as any);
    if (!(asVendor instanceof Response) && wantVendor) {
      authRole = "VENDOR";
      const vendor = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
      if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 400 });
      // returns for orders that include items from this vendor (join via order -> items -> product.vendorId)
      scope = { order: { items: { some: { product: { vendorId: vendor.id } } } } } as any;
    } else {
      // customer
      const token = getBearer(req as any);
      if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
      const { sub: userId } = verifyToken<{ sub: string }>(token);
      scope = { userId };
    }
  }

  const where: any = { ...scope };
  if (status) where.status = status;

  const [items, total] = await Promise.all([
    prisma.returnRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: {
        order: { select: { id: true, status: true, createdAt: true } },
        ///Order: false, // safety; model has alias Order already
      },
    }),
    prisma.returnRequest.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize, role: authRole }));
}

/**
 * POST /api/returns
 * Customer creates a return for an order item.
 * Body: { orderId, orderItemId, reason, images?[] , notes? }
 */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { orderId, orderItemId, reason, images, notes } = await req.json();
  if (!orderId || !orderItemId || !reason) {
    return NextResponse.json(err("orderId, orderItemId and reason are required"), { status: 400 });
  }

  // validate ownership
  const owns = await prisma.order.findFirst({ where: { id: orderId, userId } });
  if (!owns) return NextResponse.json(err("Order not found"), { status: 404 });

  // ensure item belongs to order
  const item = await prisma.orderItem.findFirst({ where: { id: orderItemId, orderId } });
  if (!item) return NextResponse.json(err("Order item not found"), { status: 404 });

  const created = await prisma.returnRequest.create({
    data: {
      orderId,
      orderItemId,
      userId,
      reason,
      images: Array.isArray(images) ? images : [],
      notes: notes ?? null,
      status: "REQUESTED",
    },
  });

  return NextResponse.json(ok(created), { status: 201 });
}

/**
 * PATCH /api/returns
 * Admin (or vendor on their order item) can update status/notes/refund.
 * Body: { id, status?, refundAmount?, notes? }
 */
export async function PATCH(req: Request) {
  const body = await req.json();
  const { id, status, refundAmount, notes } = body || {};
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  // allow admin OR vendor that owns the product of the order item
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return NextResponse.json(err("Forbidden"), { status: 403 });

    // vendor path: verify ownership
    const rr = await prisma.returnRequest.findUnique({
      where: { id },
      include: { order: { include: { items: { where: { id: body?.orderItemId ?? undefined }, include: { product: true } } } } },
    });
    if (!rr) return NextResponse.json(err("Not found"), { status: 404 });

    const vendor = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    const owns = rr.order.items.some((it) => it.product.vendorId === vendor?.id);
    if (!owns) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  const updated = await prisma.returnRequest.update({
    where: { id },
    data: {
      status: status ?? undefined,
      refundAmount: typeof refundAmount === "number" ? refundAmount : undefined,
      notes: notes ?? undefined,
    },
  });

  return NextResponse.json(ok(updated));
}
