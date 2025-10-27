import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getBearer, verifyToken } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

/** GET my addresses */
export async function GET(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const list = await prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] as any });
  return NextResponse.json(ok(list));
}

/** POST create address { name, phone, line1, city, state, pincode, country, line2?, isDefault? } */
export async function POST(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const body = await req.json();
  const required = ["name", "phone", "line1", "city", "state", "pincode", "country"];
  for (const k of required) if (!body[k]) return NextResponse.json(err(`${k} required`), { status: 400 });

  // if making default, unset others
  if (body.isDefault) {
    await prisma.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }

  const created = await prisma.address.create({ data: { ...body, userId } });
  return NextResponse.json(ok(created), { status: 201 });
}

/** PATCH update or set default. Body: { id, ...fields } */
export async function PATCH(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { id, ...rest } = await req.json();
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  if (rest.isDefault) {
    await prisma.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }

  const up = await prisma.address.update({
    where: { id },
    data: {
      name: rest.name ?? undefined,
      phone: rest.phone ?? undefined,
      line1: rest.line1 ?? undefined,
      line2: rest.line2 ?? undefined,
      city: rest.city ?? undefined,
      state: rest.state ?? undefined,
      pincode: rest.pincode ?? undefined,
      country: rest.country ?? undefined,
      isDefault: typeof rest.isDefault === "boolean" ? rest.isDefault : undefined,
    },
  }).catch(() => null);

  if (!up) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(up));
}

/** DELETE address { id } */
export async function DELETE(req: Request) {
  const token = getBearer(req as any);
  if (!token) return NextResponse.json(err("Unauthorized"), { status: 401 });
  const { sub: userId } = verifyToken<{ sub: string }>(token);

  const { id } = await req.json();
  if (!id) return NextResponse.json(err("id required"), { status: 400 });

  const addr = await prisma.address.findUnique({ where: { id } });
  if (!addr || addr.userId !== userId) return NextResponse.json(err("Not found"), { status: 404 });

  await prisma.address.delete({ where: { id } });
  return NextResponse.json(ok({ deleted: true }));
}
