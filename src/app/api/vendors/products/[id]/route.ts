import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireAdmin } from "@/lib/adminAuth";
import { requireVendor } from "@/lib/vendorAuth";

/** GET /api/products/[id] — public detail with variants + review stats */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = params.id;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      variants: true,
      vendor: { select: { id: true, storeName: true } },
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
      reviews: {
        take: 5,
        orderBy: { createdAt: "desc" },
        select: { id: true, rating: true, title: true, content: true, createdAt: true, user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!product) return NextResponse.json(err("Not found"), { status: 404 });

  // quick aggregate
  const agg = await prisma.review.aggregate({
    where: { productId: id },
    _avg: { rating: true },
    _count: { _all: true },
  });

  return NextResponse.json(ok({ product, ratingAvg: agg._avg.rating ?? 0, reviewsCount: agg._count._all }));
}

/** PATCH /api/products/[id] — admin or owning vendor */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const id = params.id;
  const body = await req.json();

  // allow admin OR owning vendor
  let allowed = false;
  let vendorIdForCheck: string | null = null;

  const asAdmin = requireAdmin(req as any);
  if (!(asAdmin instanceof Response)) {
    allowed = true;
  } else {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;

    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v) return NextResponse.json(err("Vendor not found"), { status: 404 });
    vendorIdForCheck = v.id;

    const p = await prisma.product.findUnique({ where: { id }, select: { vendorId: true } });
    if (!p || p.vendorId !== vendorIdForCheck) return NextResponse.json(err("Forbidden"), { status: 403 });
    allowed = true;
  }

  if (!allowed) return NextResponse.json(err("Forbidden"), { status: 403 });

  const updated = await prisma.product.update({
    where: { id },
    data: {
      title: body.title ?? undefined,
      price: typeof body.price === "number" ? body.price : undefined,
      mrp: typeof body.mrp === "number" ? body.mrp : undefined,
      discountPct: typeof body.discountPct === "number" ? body.discountPct : undefined,
      brand: body.brand ?? undefined,
      model: body.model ?? undefined,
      images: Array.isArray(body.images) ? body.images : undefined,
      highlights: Array.isArray(body.highlights) ? body.highlights : undefined,
      descriptionRaw: body.descriptionRaw ?? undefined,
      specs: body.specs ?? undefined,
      shipping: body.shipping ?? undefined,
      returnPolicy: body.returnPolicy ?? undefined,
      seo: body.seo ?? undefined,
      status: body.status ?? undefined,
      inStock: typeof body.inStock === "boolean" ? body.inStock : undefined,
      stockQty: typeof body.stockQty === "number" ? body.stockQty : undefined,
      categoryId: body.categoryId ?? undefined,
      subCategoryId: body.subCategoryId ?? undefined,
    },
  });

  return NextResponse.json(ok(updated));
}

/** DELETE /api/products/[id] — admin or owning vendor */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const id = params.id;

  // admin or vendor who owns it
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;

    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v) return NextResponse.json(err("Vendor not found"), { status: 404 });

    const p = await prisma.product.findUnique({ where: { id }, select: { vendorId: true } });
    if (!p || p.vendorId !== v.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  await prisma.product.delete({ where: { id } }).catch(() => null);
  return NextResponse.json(ok({ deleted: true }));
}
