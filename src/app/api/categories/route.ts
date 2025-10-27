import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";

// Public list
export async function GET() {
  const items = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { subCategories: true },
  });
  return NextResponse.json(ok(items));
}

// Admin create (keep public for now; lock later with requireAdmin)
export async function POST(req: Request) {
  const body = await req.json();
  if (!body.name || !body.slug) return NextResponse.json(err("name & slug required"), { status: 400 });
  const created = await prisma.category.create({ data: body });
  return NextResponse.json(ok(created), { status: 201 });
}
