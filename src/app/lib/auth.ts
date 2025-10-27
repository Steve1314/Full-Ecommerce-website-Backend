import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

type JwtPayload = {
  sub: string;           // user id
  role: "ADMIN" | "VENDOR" | "CUSTOMER";
  email?: string;
  iat?: number;
  exp?: number;
};

const SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

export function signToken(payload: Omit<JwtPayload, "iat" | "exp">, expiresIn = "7d") {
  return jwt.sign(payload, SECRET, { expiresIn });
}

export function verifyToken<T = JwtPayload>(token: string): T {
  return jwt.verify(token, SECRET) as unknown as T;
}

export function decodeToken<T = JwtPayload>(token: string): T | null {
  try {
    return jwt.decode(token) as T | null;
  } catch {
    return null;
  }
}

export function getBearer(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer") return null;
  return token || null;
}
