import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

interface Params { params: { id: string } }

// GET one vendor
export async function GET(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const v = await prisma.vendor.findUnique({
    where: { id: params.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true } },
      kyc: true,
      profile: true,
      products: { select: { id: true, title: true, status: true, price: true, createdAt: true } },
    },
  });
  if (!v) return NextResponse.json(err("Vendor not found"), { status: 404 });
  return NextResponse.json(ok(v));
}

// PATCH: update vendor + nested kyc/profile
export async function PATCH(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const data = await req.json();
  // allow partial updates; upsert nested docs
  const updated = await prisma.vendor.update({
    where: { id: params.id },
    data: {
      storeName: data.storeName ?? undefined,
      category: data.category ?? undefined,
      address: data.address ?? undefined,
      city: data.city ?? undefined,
      state: data.state ?? undefined,
      pincode: data.pincode ?? undefined,
      website: data.website ?? undefined,
      profile: data.profile
        ? {
            upsert: {
              where: { vendorId: params.id },
              update: { ...data.profile },
              create: { vendorId: params.id, ...data.profile },
            },
          }
        : undefined,
      kyc: data.kyc
        ? {
            upsert: {
              where: { vendorId: params.id },
              update: { ...data.kyc },
              create: { vendorId: params.id, ...data.kyc, documents: data.kyc.documents ?? [] },
            },
          }
        : undefined,
    },
    include: { user: true, kyc: true, profile: true },
  });

  return NextResponse.json(ok(updated));
}

// DELETE vendor (does not delete user)
export async function DELETE(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  await prisma.vendor.delete({ where: { id: params.id } }).catch(() => {});
  return NextResponse.json(ok({ deleted: true }));
}
