import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";

/** GET: my vendor profile */
export async function GET(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({
    where: { userId: (auth as any).sub },
    include: { profile: true, kyc: true },
  });

  if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 404 });
  return NextResponse.json(ok(vendor));
}

/** PATCH: update vendor basics/profile */
export async function PATCH(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const body = await req.json();
  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor profile not found"), { status: 404 });

  const updated = await prisma.vendor.update({
    where: { id: vendor.id },
    data: {
      storeName: body.storeName ?? undefined,
      category: body.category ?? undefined,
      address: body.address ?? undefined,
      city: body.city ?? undefined,
      state: body.state ?? undefined,
      pincode: body.pincode ?? undefined,
      website: body.website ?? undefined,
      profile: {
        upsert: {
          create: {
            description: body.description ?? null,
            address: body.profileAddress ?? null,
            logo: body.logo ?? null,
            banner: body.banner ?? null,
            socialLinks: body.socialLinks ?? null,
          },
          update: {
            description: body.description ?? undefined,
            address: body.profileAddress ?? undefined,
            logo: body.logo ?? undefined,
            banner: body.banner ?? undefined,
            socialLinks: body.socialLinks ?? undefined,
          },
        },
      },
    },
    include: { profile: true },
  });

  return NextResponse.json(ok(updated));
}
