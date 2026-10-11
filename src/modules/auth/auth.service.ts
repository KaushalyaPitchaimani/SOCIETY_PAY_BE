import { prisma } from "../../prisma/client";
import { hashPassword, comparePassword } from "../../utils/hash";
import { signToken } from "../../utils/jwt";
import { generateToken } from "../../utils/token";

import type { RegisterInput, LoginInput } from "./auth.validation";

export const registerUser = async (data: RegisterInput) => {
  const existingRoom = await prisma.user.findUnique({
    where: {
      roomNumber: data.roomNumber,
    },
    select: {
      id: true,
    },
  });

  if (existingRoom) {
    throw new Error("Room already registered");
  }

  const existingEmail = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
    select: {
      id: true,
    },
  });

  if (existingEmail) {
    throw new Error("Email already registered");
  }

  const passwordHash = await hashPassword(data.password);
  const token = generateToken();

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        roomNumber: data.roomNumber,
        mobile: data.mobile,
        passwordHash,

        // Never accept ADMIN from registration request.
        role: "RESIDENT",

        isVerified: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        roomNumber: true,
        isVerified: true,
        createdAt: true,
      },
    });

    await tx.emailVerification.create({
      data: {
        userId: createdUser.id,
        token,
        type: "VERIFICATION",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    return createdUser;
  });

  console.log(`[STUB EMAIL] Verification Link: /api/v1/auth/verify/${token}`);

  return user;
};

export const verifyEmail = async (token: string) => {
  const record = await prisma.emailVerification.findUnique({
    where: {
      token,
    },
  });

  if (!record) {
    throw new Error("Invalid token");
  }

  if (record.usedAt) {
    throw new Error("Link already used");
  }

  if (record.expiresAt < new Date()) {
    throw new Error("Link expired");
  }

  await prisma.$transaction([
    prisma.user.update({
      where: {
        id: record.userId,
      },
      data: {
        isVerified: true,
      },
    }),

    prisma.emailVerification.update({
      where: {
        id: record.id,
      },
      data: {
        usedAt: new Date(),
      },
    }),
  ]);
};

export const loginUser = async (data: LoginInput) => {
  const user = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  if (!user) {
    throw new Error("Invalid credentials");
  }

  const isMatch = await comparePassword(data.password, user.passwordHash);

  if (!isMatch) {
    throw new Error("Invalid credentials");
  }

  if (!user.isVerified) {
    throw new Error("Email not verified");
  }

  if (!user.isActive) {
    throw new Error("Account disabled");
  }

  const token = signToken({
    userId: user.id,
    role: user.role,
  });

  return {
    token,

    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      roomNumber: user.roomNumber,
      role: user.role,
      isVerified: user.isVerified,
    },
  };
};

export const logoutUser = async (token: string) => {
  await prisma.tokenBlacklist.create({
    data: {
      token,
    },
  });
};

export const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  // Prevent email enumeration.
  if (!user) {
    return;
  }

  const token = generateToken();

  await prisma.$transaction([
    prisma.emailVerification.updateMany({
      where: {
        userId: user.id,
        type: "PASSWORD_RESET",
        usedAt: null,
      },
      data: {
        usedAt: new Date(),
      },
    }),

    prisma.emailVerification.create({
      data: {
        userId: user.id,
        token,
        type: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    }),
  ]);

  console.log(`[STUB EMAIL] Reset Link: /api/v1/auth/reset-password/${token}`);
};

export const resetPassword = async (token: string, newPassword: string) => {
  const record = await prisma.emailVerification.findUnique({
    where: {
      token,
    },
  });

  if (!record) {
    throw new Error("Invalid token");
  }

  if (record.type !== "PASSWORD_RESET") {
    throw new Error("Invalid token");
  }

  if (record.usedAt) {
    throw new Error("Link already used");
  }

  if (record.expiresAt < new Date()) {
    throw new Error("Link expired");
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: {
        id: record.userId,
      },
      data: {
        passwordHash,
      },
    }),

    prisma.emailVerification.update({
      where: {
        id: record.id,
      },
      data: {
        usedAt: new Date(),
      },
    }),
  ]);
};
