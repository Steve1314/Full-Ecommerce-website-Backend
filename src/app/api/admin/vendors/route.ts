import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

// GET: list vendors (optional ?q= & pagination)
export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));
  const skip = (page - 1) * pageSize;

  const where: any = q
    ? {
        OR: [
          { storeName: { contains: q, mode: "insensitive" } },
          { user: { name: { contains: q, mode: "insensitive" } } },
          { user: { email: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.vendor.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true } },
        kyc: true,
        profile: true,
        products: { select: { id: true } },
      },
    }),
    prisma.vendor.count({ where }),
  ]);

  return NextResponse.json(ok({ items, total, page, pageSize }));
}

// POST: create a vendor for an existing user (makes user role VENDOR if needed)
export async function POST(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { userId, storeName, ...rest } = await req.json();
  if (!userId || !storeName) return NextResponse.json(err("userId and storeName required"), { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return NextResponse.json(err("User not found"), { status: 404 });

  // ensure role VENDOR
  if (user.role !== "VENDOR") {
    await prisma.user.update({ where: { id: user.id }, data: { role: "VENDOR" } });
  }

  const vendor = await prisma.vendor.create({
    data: {
      userId,
      storeName,
      category: rest.category ?? null,
      address: rest.address ?? null,
      city: rest.city ?? null,
      state: rest.state ?? null,
      pincode: rest.pincode ?? null,
      website: rest.website ?? null,
    },
  });

  // bootstrap profile + kyc shells
  await prisma.vendorProfile.create({ data: { vendorId: vendor.id, rating: 0 } }).catch(() => {});
  await prisma.kYC.create({ data: { vendorId: vendor.id, verified: false, documents: [] } }).catch(() => {});

  return NextResponse.json(ok(vendor), { status: 201 });
}
