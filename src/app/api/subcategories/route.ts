import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
// import { requireAdmin } from "@/lib/adminAuth"; // uncomment to lock writes

/**
 * GET /api/subcategories?categoryId=
 * Public list (optionally filtered by parent category)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const categoryId = searchParams.get("categoryId") || undefined;

  const items = await prisma.subCategory.findMany({
    where: categoryId ? { categoryId } : {},
    orderBy: { name: "asc" },
  });

  return NextResponse.json(ok(items));
}

/**
 * POST /api/subcategories
 * Body: { name, slug, description?, image?, categoryId }
 */
export async function POST(req: Request) {
  // const admin = requireAdmin(req as any); if (admin instanceof Response) return admin as any;
  const body = await req.json();
  if (!body.name || !body.slug || !body.categoryId) {
    return NextResponse.json(err("name, slug, categoryId required"), { status: 400 });
  }
  const created = await prisma.subCategory.create({ data: body });
  return NextResponse.json(ok(created), { status: 201 });
}

/**
 * PATCH /api/subcategories
 * Body: { id, name?, slug?, description?, image?, categoryId? }
 */
export async function PATCH(req: Request) {
  // const admin = requireAdmin(req as any); if (admin instanceof Response) return admin as any;
  const { id, ...rest } = await req.json();
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  const updated = await prisma.subCategory.update({
    where: { id },
    data: {
      name: rest.name ?? undefined,
      slug: rest.slug ?? undefined,
      description: rest.description ?? undefined,
      image: rest.image ?? undefined,
      categoryId: rest.categoryId ?? undefined,
    },
  }).catch(() => null);

  if (!updated) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(updated));
}

/**
 * DELETE /api/subcategories
 * Body: { id }
 */
export async function DELETE(req: Request) {
  // const admin = requireAdmin(req as any); if (admin instanceof Response) return admin as any;
  const { id } = await req.json();
  if (!id) return NextResponse.json(err("id required"), { status: 400 });
  await prisma.subCategory.delete({ where: { id } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
