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
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { items: { some: { product: { vendorId: vendor.id } } } },
      orderBy: { createdAt: "desc" },
      skip, take,
      include: {
        items: {
          where: { product: { vendorId: vendor.id } },
          include: { product: { select: { id: true, title: true, images: true } } },
        },
        payment: true,
        shipment: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.order.count({ where: { items: { some: { product: { vendorId: vendor.id } } } } }),
  ]);

  return NextResponse.json(ok({ items: orders, total, page, pageSize }));
}
