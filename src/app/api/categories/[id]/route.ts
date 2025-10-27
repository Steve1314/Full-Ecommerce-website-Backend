import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

export async function GET(_: Request, { params }: Params) {
  const cat = await prisma.category.findUnique({
    where: { id: params.id },
    include: { subCategories: true },
  });
  if (!cat) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(cat));
}

export async function PATCH(req: Request, { params }: Params) {
  const data = await req.json();
  const up = await prisma.category.update({ where: { id: params.id }, data }).catch(() => null);
  if (!up) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(up));
}

export async function DELETE(_: Request, { params }: Params) {
  await prisma.category.delete({ where: { id: params.id } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
