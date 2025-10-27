import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, getPagination } from "@/lib/utils";
import { Prisma } from "@prisma/client"; // 👈 add this

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  const { skip, take, page, pageSize } = getPagination(
    { page: searchParams.get("page") || "1", pageSize: searchParams.get("pageSize") || "20" },
    100
  );

  const where: Prisma.ProductWhereInput = q
    ? {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { brand: { contains: q, mode: "insensitive" } },
          { model: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: { id: true, title: true, images: true, price: true, rating: true },
    }),
    prisma.product.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize, q }));
}
