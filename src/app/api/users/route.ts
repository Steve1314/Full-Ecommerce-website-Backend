// app/api/users/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err, getPagination } from "@/lib/utils";
import { getBearer, verifyToken } from "@/lib/auth";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * GET /api/users
 * - Admin:  ?all=true&role=ADMIN|VENDOR|CUSTOMER&q=foo&page=&pageSize=
 * - Customer (default): returns "me" summary
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const all = searchParams.get("all") === "true";

  if (all) {
    // 🔒 admin list
    const admin = requireAdmin(req as any);
    if (admin instanceof Response) return admin as any;

    const role = searchParams.get("role") as "ADMIN" | "VENDOR" | "CUSTOMER" | null;
    const q = (searchParams.get("q") || "").trim();

    const { skip, take, page, pageSize } = getPagination(
      { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
      100
    );

    const where: any = {};
    if (role) where.role = role;
    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" as const } },
        { email: { contains: q, mode: "insensitive" as const } },
        { phone: { contains: q, mode: "insensitive" as const } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true, name: true, email: true, phone: true, role: true, status: true,
          wishlistCount: true, cartCount: true, createdAt: true, updatedAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json(ok({ items, total, page, pageSize, role }));
  }

  // 🙋 my summary (auth)
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, phone: true, role: true,
      preferredLanguage: true, preferredCurrency: true,
      wishlistCount: true, cartCount: true,
      createdAt: true, updatedAt: true,
    },
  });

  if (!me) return NextResponse.json(err("User not found"), { status: 404 });
  return NextResponse.json(ok(me));
}

/**
 * PATCH /api/users
 * - Admin:  { id, role?, status? }
 * - Self:   { preferredLanguage?, preferredCurrency? }
 */
export async function PATCH(req: Request) {
  const body = await req.json();

  // if `id` present → admin update target user
  if (body?.id) {
    const admin = requireAdmin(req as any);
    if (admin instanceof Response) return admin as any;

    const updated = await prisma.user.update({
      where: { id: body.id },
      data: {
        role: body.role ?? undefined,
        status: body.status ?? undefined,
      },
      select: { id: true, name: true, email: true, role: true, status: true, updatedAt: true },
    }).catch(() => null);

    if (!updated) return NextResponse.json(err("User not found"), { status: 404 });
    return NextResponse.json(ok(updated));
  }

  // otherwise update own preferences
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const me = await prisma.user.update({
    where: { id: userId },
    data: {
      preferredLanguage: body?.preferredLanguage ?? undefined,
      preferredCurrency: body?.preferredCurrency ?? undefined,
    },
    select: {
      id: true, name: true, email: true, preferredLanguage: true, preferredCurrency: true, updatedAt: true,
    },
  });

  return NextResponse.json(ok(me));
}

/**
 * DELETE /api/users
 * Admin only: { id }
 */
export async function DELETE(req: Request) {
  const admin = requireAdmin(req as any);
  if (admin instanceof Response) return admin as any;

  const { id } = await req.json();
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  await prisma.user.delete({ where: { id } }).catch(() => null);
  return NextResponse.json(ok({ deleted: true }));
}
