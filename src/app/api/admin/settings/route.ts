import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { ok, err } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const items = await prisma.setting.findMany({ orderBy: { key: "asc" } });
  return NextResponse.json(ok(items));
}

// PATCH body: { entries: [{ key: string, value: any }, ...] }
export async function PATCH(req: Request) {
  const auth = requireAdmin(req as any);
  if (auth instanceof Response) return auth as any;

  const { entries } = await req.json();
  if (!Array.isArray(entries) || entries.length === 0) {
    return NextResponse.json(err("entries[] required"), { status: 400 });
  }

  const ops = entries.map((e: any) =>
    prisma.setting.upsert({
      where: { key: e.key },
      update: { value: e.value },
      create: { key: e.key, value: e.value },
    })
  );
  const results = await Promise.all(ops);
  return NextResponse.json(ok(results));
}
