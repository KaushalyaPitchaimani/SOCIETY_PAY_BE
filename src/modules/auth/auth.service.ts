// src/auth/auth.service.ts
import { prisma } from "../../prisma/client";
import { hashPassword, comparePassword } from "../../utils/hash";
import { signToken } from "../../utils/jwt";
import { generateToken } from "../../utils/token";

export interface RegisterInput {
  name: string;
  email: string;
  roomNumber: string;
  mobile: string;
  password: string;
}

export const registerUser = async (data: RegisterInput) => {
  const existingRoom = await prisma.user.findUnique({
    where: { roomNumber: data.roomNumber },
  });
  if (existingRoom) throw new Error("Room already registered");

  const existingEmail = await prisma.user.findUnique({
    where: { email: data.email },
  });
  if (existingEmail) throw new Error("Email already registered");

  const hashed = await hashPassword(data.password);
  const token = generateToken();

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        roomNumber: data.roomNumber,
        mobile: data.mobile,
        passwordHash: hashed,
        role: "RESIDENT", // Admin cannot self-register [cite: 14, 25]
        isVerified: false,
      },
    });

    await tx.emailVerification.create({
      data: {
        userId: user.id,
        token,
        type: "VERIFICATION",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours expiry [cite: 20]
      },
    });
  });

  console.log(`[STUB EMAIL] Verification Link: /api/v1/auth/verify/${token}`);
  return {
    message:
      "Registration successful! Please check your email to verify your account.",
  };
};

export const verifyEmail = async (token: string) => {
  const record = await prisma.emailVerification.findUnique({
    where: { token },
  });

  if (!record) throw new Error("Invalid token");
  if (record.usedAt) throw new Error("Link already used");
  if (record.expiresAt < new Date()) throw new Error("Link expired");

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { isVerified: true },
    }),
    prisma.emailVerification.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return { message: "Email verified successfully! You can now log in." };
};

export interface LoginInput {
  email: string;
  password: string;
}

export const loginUser = async (data: LoginInput) => {
  const user = await prisma.user.findUnique({
    where: { email: data.email },
  });

  if (!user) throw new Error("Invalid credentials"); // Mitigates email enumeration [cite: 49]

  const isMatch = await comparePassword(data.password, user.passwordHash);
  if (!isMatch) throw new Error("Invalid credentials");

  if (!user.isVerified) throw new Error("Email not verified");

  const token = signToken({ userId: user.id, role: user.role });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      roomNumber: user.roomNumber,
      role: user.role,
    },
  };
};

export const logoutUser = async (token: string) => {
  await prisma.tokenBlacklist.create({
    data: { token },
  });
};

export const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return; // Silent execution prevents exploration [cite: 24, 56]

  const token = generateToken();

  await prisma.$transaction([
    prisma.emailVerification.updateMany({
      where: { userId: user.id, type: "PASSWORD_RESET", usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.emailVerification.create({
      data: {
        userId: user.id,
        token,
        type: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 mins expiry [cite: 24, 67]
      },
    }),
  ]);

  console.log(`[STUB EMAIL] Reset Link: /api/v1/auth/reset-password/${token}`);
};

export const resetPassword = async (token: string, newPassword: string) => {
  const record = await prisma.emailVerification.findUnique({
    where: { token },
  });

  if (!record) throw new Error("Invalid token");
  if (record.usedAt) throw new Error("Link already used");
  if (record.expiresAt < new Date()) throw new Error("Link expired");

  const hashed = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashed },
    }),
    prisma.emailVerification.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return {
    message:
      "Password reset successful! You can now log in with your new password.",
  };
};
