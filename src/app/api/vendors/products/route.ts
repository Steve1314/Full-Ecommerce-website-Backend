import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * GET /api/products
 * Filters:
 *  q, categoryId, subCategoryId, vendorId, minPrice, maxPrice,
 *  inStock=true|false, sort=latest|price_asc|price_desc|rating_desc
 * Pagination: page, pageSize (max 100)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const categoryId = searchParams.get("categoryId") || undefined;
  const subCategoryId = searchParams.get("subCategoryId") || undefined;
  const vendorId = searchParams.get("vendorId") || undefined;
  const minPrice = Number(searchParams.get("minPrice") || "");
  const maxPrice = Number(searchParams.get("maxPrice") || "");
  const inStockParam = searchParams.get("inStock");
  const sort = searchParams.get("sort") || "latest";

  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const where: any = {};
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" as const } },
      { brand: { contains: q, mode: "insensitive" as const } },
      { model: { contains: q, mode: "insensitive" as const } },
    ];
  }
  if (categoryId) where.categoryId = categoryId;
  if (subCategoryId) where.subCategoryId = subCategoryId;
  if (vendorId) where.vendorId = vendorId;
  if (!Number.isNaN(minPrice)) where.price = { ...(where.price || {}), gte: minPrice };
  if (!Number.isNaN(maxPrice)) where.price = { ...(where.price || {}), lte: maxPrice };
  if (inStockParam === "true") where.inStock = true;
  if (inStockParam === "false") where.inStock = false;

  let orderBy: any = { createdAt: "desc" as const };
  if (sort === "price_asc") orderBy = { price: "asc" as const };
  else if (sort === "price_desc") orderBy = { price: "desc" as const };
  else if (sort === "rating_desc") orderBy = { rating: "desc" as const };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip,
      take,
      select: {
        id: true,
        title: true,
        price: true,
        mrp: true,
        rating: true,
        images: true,
        inStock: true,
        stockQty: true,
        vendorId: true,
        categoryId: true,
        subCategoryId: true,
        createdAt: true,
      },
    }),
    prisma.product.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

/**
 * POST /api/products  (Admin only)
 * Basic create; vendors should use /api/vendors/products
 */
export async function POST(req: Request) {
  const admin = requireAdmin(req as any);
  if (admin instanceof Response) return admin as any;

  const b = await req.json();
  if (!b.title || typeof b.price !== "number") {
    return NextResponse.json(err("title and numeric price required"), { status: 400 });
  }

  const created = await prisma.product.create({
    data: {
      title: b.title,
      price: b.price,
      brand: b.brand ?? null,
      model: b.model ?? null,
      images: Array.isArray(b.images) ? b.images : [],
      highlights: Array.isArray(b.highlights) ? b.highlights : [],
      descriptionRaw: b.descriptionRaw ?? null,
      specs: b.specs ?? null,
      shipping: b.shipping ?? null,
      returnPolicy: b.returnPolicy ?? null,
      seo: b.seo ?? null,
      status: b.status ?? "Draft",
      vendorId: b.vendorId ?? null,
      categoryId: b.categoryId ?? null,
      subCategoryId: b.subCategoryId ?? null,
      stockQty: typeof b.stockQty === "number" ? b.stockQty : 0,
      inStock: (b.stockQty ?? 0) > 0,
    },
  });

  return NextResponse.json(ok(created), { status: 201 });
}
