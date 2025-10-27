import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const prisma = new PrismaClient();

// Set your JWT secret key in .env
// Example: JWT_SECRET="supersecretkey123"

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    // 1️⃣ Find user by email
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        vendor: {
          include: {
            kyc: true,
            profile: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    // 2️⃣ Compare password
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    // 3️⃣ Create JWT token
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );

    // 4️⃣ Remove password from response
    const { password: _, ...userData } = user;

    // 5️⃣ Return response
    return NextResponse.json(
      {
        message: "Login successful",
        user: userData,
        token,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("❌ Login error:", error);
    return NextResponse.json(
      { error: error.message ?? "Failed to login" },
      { status: 500 }
    );
  }
}
