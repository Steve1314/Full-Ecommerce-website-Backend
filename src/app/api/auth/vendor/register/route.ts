import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";
import { registerVendorSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerVendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(err("Invalid input", "VALIDATION_ERROR", parsed.error.flatten()), { status: 400 });
    }

    const { name, email, password, phone, storeName } = parsed.data;

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return NextResponse.json(err("Email already in use"), { status: 409 });

    const hash = await bcrypt.hash(password, 10);

    // Create user as VENDOR
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hash,
        role: "VENDOR",
        phone: phone ?? null,
      },
    });

    // Create vendor, + bootstrap profile/KYC
    const vendor = await prisma.vendor.create({
      data: { userId: user.id, storeName },
    });
    await prisma.vendorProfile.create({ data: { vendorId: vendor.id, rating: 0 } }).catch(() => {});
    await prisma.kYC.create({ data: { vendorId: vendor.id, verified: false, documents: [] } }).catch(() => {});

    const token = signToken({ sub: user.id, role: "VENDOR", email: user.email });

    const res = NextResponse.json(
      ok({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        vendor: { id: vendor.id, storeName: vendor.storeName },
      }),
      { status: 201 }
    );
    res.headers.append(
      "Set-Cookie",
      `token=${token}; Path=/; HttpOnly; Secure=${process.env.NODE_ENV !== "development"}; SameSite=Strict; Max-Age=${7 * 24 * 60 * 60}`
    );
    return res;
  } catch (e: any) {
    return NextResponse.json(err(e?.message || "Registration failed"), { status: 500 });
  }
}
