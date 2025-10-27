import { NextRequest, NextResponse } from "next/server";
import { getBearer, verifyToken } from "./auth";

export function requireAdmin(req: NextRequest) {
  const token = getBearer(req);
  if (!token) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  try {
    const payload = verifyToken<{ sub: string; role: string; email?: string }>(token);
    if (payload.role !== "ADMIN") {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    return payload;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid token" }, { status: 401 });
  }
}
