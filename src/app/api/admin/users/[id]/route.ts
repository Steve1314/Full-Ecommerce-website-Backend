import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

export async function GET(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const u = await prisma.user.findUnique({
    where: { id: params.id },
    select: {
      id: true, name: true, email: true, role: true, phone: true, avatar: true,
      createdAt: true, deletedAt: true, loyaltyPoints: true, wishlistCount: true, cartCount: true
    }
  });
  if (!u) return NextResponse.json(err("User not found"), { status: 404 });
  return NextResponse.json(ok(u));
}

export async function PATCH(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const data = await req.json();
  const updated = await prisma.user.update({
    where: { id: params.id },
    data: {
      name: data.name ?? undefined,
      phone: data.phone ?? undefined,
      role: data.role ?? undefined,
      avatar: data.avatar ?? undefined,
      loyaltyPoints: typeof data.loyaltyPoints === "number" ? data.loyaltyPoints : undefined,
      deletedAt: data.restore ? null : undefined,
    },
    select: { id: true, name: true, email: true, role: true, phone: true, avatar: true, deletedAt: true }
  });

  return NextResponse.json(ok(updated));
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  await prisma.user.update({ where: { id: params.id }, data: { deletedAt: new Date() } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
