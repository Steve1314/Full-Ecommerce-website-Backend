import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { getBearer, verifyToken } from "@/lib/auth";
import { requireVendor } from "@/lib/vendorAuth";

/**
 * GET /api/products
 * Query: ?categoryId=&subCategoryId=&vendorId=&min=&max=&sort=priceAsc|priceDesc|new|popular&page=&pageSize=
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const categoryId = searchParams.get("categoryId") || undefined;
  const subCategoryId = searchParams.get("subCategoryId") || undefined;
  const vendorId = searchParams.get("vendorId") || undefined;
  const min = Number(searchParams.get("min") || "");
  const max = Number(searchParams.get("max") || "");
  const sort = (searchParams.get("sort") || "new").toLowerCase();

  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const where: any = { status: { in: ["Active", "Draft", "Published", "ACTIVE", "Draft".toUpperCase()] } };
  if (categoryId) where.categoryId = categoryId;
  if (subCategoryId) where.subCategoryId = subCategoryId;
  if (vendorId) where.vendorId = vendorId;
  if (!Number.isNaN(min)) where.price = { ...(where.price || {}), gte: min };
  if (!Number.isNaN(max) && max > 0) where.price = { ...(where.price || {}), lte: max };

  let orderBy: any = { createdAt: "desc" };
  if (sort === "priceasc") orderBy = { price: "asc" };
  if (sort === "pricedesc") orderBy = { price: "desc" };
  if (sort === "popular") orderBy = { rating: "desc" };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip,
      take,
      select: {
        id: true, title: true, price: true, images: true, rating: true,
        categoryId: true, subCategoryId: true, vendorId: true, status: true, createdAt: true
      },
    }),
    prisma.product.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

/**
 * POST /api/products
 * Create product (Vendor only)
 * Body: { title, price, images?, highlights?, descriptionRaw?, categoryId?, subCategoryId? }
 */
export async function POST(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;
  const { sub: userId } = auth as { sub: string; role: "VENDOR" };

  // find vendor for this user
  const vendor = await prisma.vendor.findFirst({ where: { userId } });
  if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 400 });

  const body = await req.json();
  if (!body.title || typeof body.price !== "number") {
    return NextResponse.json(err("title and numeric price required"), { status: 400 });
  }

  const created = await prisma.product.create({
    data: {
      title: body.title,
      price: body.price,
      brand: body.brand ?? null,
      model: body.model ?? null,
      images: Array.isArray(body.images) ? body.images : [],
      highlights: Array.isArray(body.highlights) ? body.highlights : [],
      descriptionRaw: body.descriptionRaw ?? null,
      specs: body.specs ?? null,
      shipping: body.shipping ?? null,
      returnPolicy: body.returnPolicy ?? null,
      seo: body.seo ?? null,
      status: body.status ?? "Draft",
      vendorId: vendor.id,
      categoryId: body.categoryId ?? null,
      subCategoryId: body.subCategoryId ?? null,
      stockQty: typeof body.stockQty === "number" ? body.stockQty : 0,
      inStock: (body.stockQty ?? 0) > 0,
    },
  });

  return NextResponse.json(ok(created), { status: 201 });
}
