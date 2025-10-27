import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

interface Params { params: { key: string } }

export async function GET(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const s = await prisma.setting.findUnique({ where: { key: params.key } });
  if (!s) return NextResponse.json(err("Not found"), { status: 404 });
  return NextResponse.json(ok(s));
}

export async function PATCH(req: Request, { params }: Params) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { value } = await req.json();
  const up = await prisma.setting.upsert({
    where: { key: params.key },
    update: { value },
    create: { key: params.key, value },
  });
  return NextResponse.json(ok(up));
}
