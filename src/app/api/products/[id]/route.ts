import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";
import { requireAdmin } from "@/lib/adminAuth";

interface Params { params: { id: string } }

/** Public: get one product */
export async function GET(_: Request, { params }: Params) {
  const p = await prisma.product.findUnique({
    where: { id: params.id },
    include: {
      vendor: { select: { id: true, storeName: true } },
      category: { select: { id: true, name: true } },
      subCategory: { select: { id: true, name: true } },
      reviews: {
        take: 5,
        orderBy: { createdAt: "desc" },
        select: { id: true, rating: true, title: true, content: true, user: { select: { id: true, name: true } }, createdAt: true },
      },
      variants: true,
    },
  });
  if (!p) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(p));
}

/** Vendor/Admin: update product */
export async function PATCH(req: Request, { params }: Params) {
  const body = await req.json();

  // allow vendor OR admin
  const vendorAuth = requireVendor(req as any);
  let canProceed = !(vendorAuth instanceof Response);
  let vendorId: string | null = null;
  if (canProceed) {
    const vendorForUser = await prisma.vendor.findFirst({ where: { userId: (vendorAuth as any).sub } });
    vendorId = vendorForUser?.id ?? null;
    // ensure product belongs to this vendor
    if (vendorId) {
      const owns = await prisma.product.findFirst({ where: { id: params.id, vendorId } });
      if (!owns) canProceed = false;
    }
  }

  if (!canProceed) {
    const adminAuth = requireAdmin(req as any);
    if (adminAuth instanceof Response) return adminAuth as any;
  }

  const updated = await prisma.product.update({
    where: { id: params.id },
    data: {
      title: body.title ?? undefined,
      price: typeof body.price === "number" ? body.price : undefined,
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
      stockQty: typeof body.stockQty === "number" ? body.stockQty : undefined,
      inStock: typeof body.inStock === "boolean" ? body.inStock : undefined,
      categoryId: body.categoryId ?? undefined,
      subCategoryId: body.subCategoryId ?? undefined,
    },
  }).catch(() => null);

  if (!updated) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(updated));
}

/** Vendor/Admin: delete product */
export async function DELETE(req: Request, { params }: Params) {
  // vendor can delete own product; admin can delete any
  const vendorAuth = requireVendor(req as any);
  let canProceed = !(vendorAuth instanceof Response);
  if (canProceed) {
    const vendor = await prisma.vendor.findFirst({ where: { userId: (vendorAuth as any).sub } });
    const own = await prisma.product.findFirst({ where: { id: params.id, vendorId: vendor?.id } });
    canProceed = !!own;
  }
  if (!canProceed) {
    const adminAuth = requireAdmin(req as any);
    if (adminAuth instanceof Response) return adminAuth as any;
  }

  await prisma.product.delete({ where: { id: params.id } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
