import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

// PATCH mark single as read
export async function PATCH(req: Request, { params }: Params) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const n = await prisma.notification.findUnique({ where: { id: params.id } });
  if (!n || n.userId !== userId) return NextResponse.json(err("Not found"), { status: 404 });

  const up = await prisma.notification.update({ where: { id: params.id }, data: { readAt: new Date() } });
  return NextResponse.json(ok(up));
}

// DELETE notification
export async function DELETE(req: Request, { params }: Params) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const n = await prisma.notification.findUnique({ where: { id: params.id } });
  if (!n || n.userId !== userId) return NextResponse.json(err("Not found"), { status: 404 });

  await prisma.notification.delete({ where: { id: params.id } });
  return NextResponse.json(ok({ deleted: true }));
}
