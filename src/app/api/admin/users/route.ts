import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err, getPagination } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const role = searchParams.get("role") || undefined;
  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const where: any = {};
  if (q) where.OR = [
    { name: { contains: q, mode: "insensitive" } },
    { email: { contains: q, mode: "insensitive" } },
    { phone: { contains: q, mode: "insensitive" } },
  ];
  if (role) where.role = role;

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip, take,
      select: { id: true, name: true, email: true, role: true, phone: true, createdAt: true, deletedAt: true }
    }),
    prisma.user.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}
