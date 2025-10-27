import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

export async function PATCH(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { status, method } = await req.json();
  const updated = await prisma.payout.update({
    where: { id: params.id },
    data: { status: status ?? undefined, method: method ?? undefined }
  }).catch(() => null);

  if (!updated) return NextResponse.json(err("Payout not found"), { status: 404 });
  return NextResponse.json(ok(updated));
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  await prisma.payout.delete({ where: { id: params.id } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
