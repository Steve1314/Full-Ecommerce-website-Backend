import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

// GET: list KYC entries (filters: ?status=pending|verified)
export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get("status") || "").toLowerCase();

  const where: any = {};
  if (status === "pending") where.verified = false;
  if (status === "verified") where.verified = true;

  const items = await prisma.kYC.findMany({
    where,
    orderBy: { submittedAt: "desc" },
    include: {
      vendor: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  return NextResponse.json(ok(items));
}

// PATCH: verify/reject KYC { vendorId, verified: boolean }
export async function PATCH(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { vendorId, verified } = await req.json();
  if (!vendorId || typeof verified !== "boolean") {
    return NextResponse.json(err("vendorId and verified(boolean) required"), { status: 400 });
  }

  const up = await prisma.kYC.update({
    where: { vendorId },
    data: { verified, verifiedAt: verified ? new Date() : null },
  });

  return NextResponse.json(ok(up));
}
