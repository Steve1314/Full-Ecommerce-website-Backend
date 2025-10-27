import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";

export async function GET(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const where: any = { vendorId: vendor.id };
  if (status) where.status = status;

  const [items, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip, take,
      include: { items: true, order: true },
    }),
    prisma.shipment.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

export async function POST(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const { orderId, items, carrier, trackingNumber } = await req.json();
  if (!orderId || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json(err("orderId and items required"), { status: 400 });
    }

  const created = await prisma.shipment.create({
    data: {
      orderId,
      vendorId: vendor.id,
      carrier: carrier ?? null,
      trackingNumber: trackingNumber ?? null,
      status: "CREATED",
      items: { create: items.map((i: any) => ({ orderItemId: i.orderItemId, quantity: i.quantity })) },
    },
    include: { items: true },
  });

  return NextResponse.json(ok(created), { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const body = await req.json();
  const s = await prisma.shipment.findUnique({ where: { id: body.id } });
  if (!s || s.vendorId !== vendor.id) return NextResponse.json(err("Not found / forbidden"), { status: 404 });

  const up = await prisma.shipment.update({
    where: { id: body.id },
    data: {
      status: body.status ?? undefined,
      carrier: body.carrier ?? undefined,
      trackingNumber: body.trackingNumber ?? undefined,
      shippedAt: body.shippedAt ? new Date(body.shippedAt) : undefined,
      deliveredAt: body.deliveredAt ? new Date(body.deliveredAt) : undefined,
      meta: body.meta ?? undefined,
    },
  });

  return NextResponse.json(ok(up));
}
