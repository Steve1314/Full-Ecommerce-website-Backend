import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireAdmin } from "@/lib/adminAuth";
import { requireVendor } from "@/lib/vendorAuth";

/**
 * GET /api/products/variants?productId=
 * Vendor/Admin only (scoped to vendor if vendor)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const productId = searchParams.get("productId") || undefined;
  if (!productId) return NextResponse.json(err("productId required"), { status: 400 });

  // allow admin, or vendor that owns the product
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;
    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v) return NextResponse.json(err("Vendor not found"), { status: 404 });

    const p = await prisma.product.findUnique({ where: { id: productId }, select: { vendorId: true } });
    if (!p || p.vendorId !== v.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  const items = await prisma.productVariant.findMany({
    where: { productId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(ok(items));
}

/**
 * POST /api/products/variants
 * Body: { productId, sku, attributes?, images?, price?, mrp?, stockQty? }
 * Admin/Vendor (must own product)
 */
export async function POST(req: Request) {
  const body = await req.json();
  if (!body.productId || !body.sku) return NextResponse.json(err("productId & sku required"), { status: 400 });

  // guard
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;
    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v) return NextResponse.json(err("Vendor not found"), { status: 404 });

    const p = await prisma.product.findUnique({ where: { id: body.productId }, select: { vendorId: true } });
    if (!p || p.vendorId !== v.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  const created = await prisma.productVariant.create({
    data: {
      productId: body.productId,
      sku: body.sku,
      barcode: body.barcode ?? null,
      attributes: body.attributes ?? null,
      images: Array.isArray(body.images) ? body.images : [],
      price: typeof body.price === "number" ? body.price : null,
      mrp: typeof body.mrp === "number" ? body.mrp : null,
      stockQty: typeof body.stockQty === "number" ? body.stockQty : 0,
      inStock: (body.stockQty ?? 0) > 0,
    },
  });

  return NextResponse.json(ok(created), { status: 201 });
}

/**
 * PATCH /api/products/variants
 * Body: { id, ...fields }
 */
export async function PATCH(req: Request) {
  const body = await req.json();
  if (!body.id) return NextResponse.json(err("id required"), { status: 400 });

  const variant = await prisma.productVariant.findUnique({ where: { id: body.id }, include: { product: true } });
  if (!variant) return NextResponse.json(err("Not found"), { status: 404 });

  // guard: admin or owning vendor
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;
    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v || variant.product.vendorId !== v.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  const updated = await prisma.productVariant.update({
    where: { id: body.id },
    data: {
      sku: body.sku ?? undefined,
      barcode: body.barcode ?? undefined,
      attributes: body.attributes ?? undefined,
      images: Array.isArray(body.images) ? body.images : undefined,
      price: typeof body.price === "number" ? body.price : undefined,
      mrp: typeof body.mrp === "number" ? body.mrp : undefined,
      stockQty: typeof body.stockQty === "number" ? body.stockQty : undefined,
      inStock: typeof body.inStock === "boolean" ? body.inStock : undefined,
    },
  });

  return NextResponse.json(ok(updated));
}

/**
 * DELETE /api/products/variants
 * Body: { id }
 */
export async function DELETE(req: Request) {
  const body = await req.json();
  if (!body.id) return NextResponse.json(err("id required"), { status: 400 });

  const variant = await prisma.productVariant.findUnique({ where: { id: body.id }, include: { product: true } });
  if (!variant) return NextResponse.json(err("Not found"), { status: 404 });

  // guard: admin or owning vendor
  const asAdmin = requireAdmin(req as any);
  if (asAdmin instanceof Response) {
    const asVendor = requireVendor(req as any);
    if (asVendor instanceof Response) return asVendor as any;
    const v = await prisma.vendor.findFirst({ where: { userId: (asVendor as any).sub } });
    if (!v || variant.product.vendorId !== v.id) return NextResponse.json(err("Forbidden"), { status: 403 });
  }

  await prisma.productVariant.delete({ where: { id: body.id } });
  return NextResponse.json(ok({ deleted: true }));
}
