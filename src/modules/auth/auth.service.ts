import { prisma } from "../../prisma/client";
import { hashPassword, comparePassword } from "../../utils/hash";
import { signToken } from "../../utils/jwt";
import { generateToken } from "../../utils/token";

export const registerUser = async (data: any) => {
  const existing = await prisma.user.findUnique({
    where: { email: data.email },
  });

  if (existing) throw new Error("Email already exists");

  const hashed = await hashPassword(data.password);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      roomNumber: data.roomNumber,
      mobile: data.mobile,
      passwordHash: hashed,
    },
  });

  const token = generateToken();

  await prisma.emailVerification.create({
    data: {
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  console.log("Verify Token:", token);

  return { message: "Registered. Verify email." };
};

export const verifyEmail = async (token: string) => {
  const record = await prisma.emailVerification.findUnique({
    where: { token },
  });

  if (!record) throw new Error("Invalid token");
  if (record.usedAt) throw new Error("Already used");
  if (record.expiresAt < new Date())
    throw new Error("Token expired");

  await prisma.user.update({
    where: { id: record.userId },
    data: { isVerified: true },
  });

  await prisma.emailVerification.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });

  return { message: "Email verified" };
};

export const loginUser = async (data: any) => {
  const user = await prisma.user.findUnique({
    where: { email: data.email },
  });

  if (!user) throw new Error("User not found");

  const isMatch = await comparePassword(
    data.password,
    user.passwordHash
  );

  if (!isMatch) throw new Error("Invalid password");
  if (!user.isVerified) throw new Error("Email not verified");

  const token = signToken({ userId: user.id });

  return { token };
};

export const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) throw new Error("User not found");

  const token = generateToken();

  await prisma.emailVerification.create({
    data: {
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  console.log("Reset Token:", token);

  return { message: "Reset token generated" };
};

export const resetPassword = async (
  token: string,
  newPassword: string
) => {
  const record = await prisma.emailVerification.findUnique({
    where: { token },
  });

  if (!record) throw new Error("Invalid token");
  if (record.usedAt) throw new Error("Already used");

  const hashed = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: record.userId },
    data: { passwordHash: hashed },
  });

  await prisma.emailVerification.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });

  return { message: "Password reset successful" };
};