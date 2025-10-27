import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";
import { requireVendor } from "@/lib/vendorAuth";

/** GET my KYC */
export async function GET(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const kyc = await prisma.kYC.findUnique({ where: { vendorId: vendor.id } });
  return NextResponse.json(ok(kyc || null));
}

/** POST submit/update KYC */
export async function POST(req: Request) {
  const auth = requireVendor(req as any);
  if (auth instanceof Response) return auth as any;

  const body = await req.json();
  const vendor = await prisma.vendor.findFirst({ where: { userId: (auth as any).sub } });
  if (!vendor) return NextResponse.json(err("Vendor not found"), { status: 404 });

  const up = await prisma.kYC.upsert({
    where: { vendorId: vendor.id },
    create: {
      vendorId: vendor.id,
      gstNumber: body.gstNumber ?? null,
      panNumber: body.panNumber ?? null,
      accountName: body.accountName ?? null,
      bankAccount: body.bankAccount ?? null,
      ifsc: body.ifsc ?? null,
      upi: body.upi ?? null,
      documents: Array.isArray(body.documents) ? body.documents : [],
      verified: false,
    },
    update: {
      gstNumber: body.gstNumber ?? undefined,
      panNumber: body.panNumber ?? undefined,
      accountName: body.accountName ?? undefined,
      bankAccount: body.bankAccount ?? undefined,
      ifsc: body.ifsc ?? undefined,
      upi: body.upi ?? undefined,
      documents: Array.isArray(body.documents) ? body.documents : undefined,
    },
  });

  return NextResponse.json(ok(up), { status: 201 });
}
