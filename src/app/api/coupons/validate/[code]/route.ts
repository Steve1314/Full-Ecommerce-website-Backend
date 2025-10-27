import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

interface Params { params: { code: string } }

// GET /api/coupons/validate/FOO?subtotal=1000
export async function GET(req: Request, { params }: Params) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { searchParams } = new URL(req.url);
  const subtotal = Number(searchParams.get("subtotal") || 0);

  const coupon = await prisma.coupon.findUnique({ where: { code: params.code } });
  if (!coupon || !coupon.active) return NextResponse.json(err("Invalid coupon"), { status: 404 });

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) return NextResponse.json(err("Coupon not started"), { status: 400 });
  if (coupon.endsAt && coupon.endsAt < now) return NextResponse.json(err("Coupon expired"), { status: 400 });

  if (coupon.usageLimit != null) {
    const used = await prisma.couponRedemption.count({ where: { couponId: coupon.id } });
    if (used >= coupon.usageLimit) return NextResponse.json(err("Usage limit reached"), { status: 400 });
  }
  if (coupon.perUserLimit != null) {
    const used = await prisma.couponRedemption.count({ where: { couponId: coupon.id, userId } });
    if (used >= coupon.perUserLimit) return NextResponse.json(err("Per-user limit reached"), { status: 400 });
  }
  if (coupon.minPurchase && subtotal < coupon.minPurchase) {
    return NextResponse.json(err(`Minimum purchase ${coupon.minPurchase} required`), { status: 400 });
  }

  let discount = 0;
  if (coupon.type === "PERCENT") discount = (subtotal * coupon.value) / 100;
  else discount = coupon.value;
  if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);

  return NextResponse.json(ok({ valid: true, discount, coupon }));
}
