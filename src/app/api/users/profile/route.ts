import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

/** GET current user's profile */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, phone: true, avatar: true,
      gender: true, dob: true, role: true, loyaltyPoints: true,
      preferredCurrency: true, preferredLanguage: true,
      wishlistCount: true, cartCount: true, createdAt: true, updatedAt: true,
    },
  });
  if (!user) return NextResponse.json(err("User not found"), { status: 404 });
  return NextResponse.json(ok(user));
}

/** PATCH update basic profile fields */
export async function PATCH(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const body = await req.json();
  const up = await prisma.user.update({
    where: { id: userId },
    data: {
      name: body.name ?? undefined,
      phone: body.phone ?? undefined,
      avatar: body.avatar ?? undefined,
      gender: body.gender ?? undefined,
      dob: body.dob ? new Date(body.dob) : undefined,
      preferredCurrency: body.preferredCurrency ?? undefined,
      preferredLanguage: body.preferredLanguage ?? undefined,
    },
  });

  return NextResponse.json(ok(up));
}
