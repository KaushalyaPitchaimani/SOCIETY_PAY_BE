// src/auth/auth.controller.ts
import { Request, Response } from "express";
import * as AuthService from "./auth.service";

export const register = async (req: Request, res: Response) => {
  try {
    const result = await AuthService.registerUser(req.body);
    res.status(201).json(result);
  } catch (error) {
    const err = error as Error;
    if (err.message === "Room already registered") {
      return res.status(409).json({
        error: "Room already registered",
        message: `Room ${req.body.roomNumber} already has an account.`,
      });
    }
    if (err.message === "Email already registered") {
      return res.status(409).json({ error: "Email already registered" });
    }
    res.status(400).json({ error: "Validation failed", message: err.message });
  }
};

export const verify = async (req: Request, res: Response) => {
  try {
    const result = await AuthService.verifyEmail(req.params.token as string);
    res.status(200).json(result);
  } catch (error) {
    const err = error as Error;
    if (err.message === "Invalid token") {
      return res.status(404).json({ error: "Invalid verification link" });
    }
    if (err.message === "Link already used") {
      return res.status(410).json({
        error: "Link already used",
        message: "This link has already been used. Please log in.",
      });
    }
    if (err.message === "Link expired") {
      return res.status(410).json({
        error: "Link expired",
        message:
          "This verification link has expired (24 hours). Please register again.",
      });
    }
    res.status(400).json({ error: "Bad request", message: err.message });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { user, token } = await AuthService.loginUser(req.body);

    res.cookie("jwt", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days [cite: 22]
      sameSite: "strict",
    });

    res.status(200).json({
      message: "Login successful",
      user,
    });
  } catch (error) {
    const err = error as Error;
    if (err.message === "Invalid credentials") {
      return res.status(401).json({
        error: "Invalid credentials",
        message: "Email or password is incorrect.",
      });
    }
    if (err.message === "Email not verified") {
      return res.status(403).json({
        error: "Email not verified",
        message: "Please verify your email before logging in.",
      });
    }
    res.status(400).json({ error: "Bad request", message: err.message });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.jwt;
    if (token) {
      await AuthService.logoutUser(token); // Blacklist it [cite: 23, 51]
    }
    res.clearCookie("jwt");
    res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    const err = error as Error;
    res.status(400).json({ error: "Logout failed", message: err.message });
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    await AuthService.forgotPassword(req.body.email);
    res.status(200).json({
      message:
        "If an account with that email exists, a reset link has been sent.",
    });
  } catch (error) {
    const err = error as Error;
    res.status(400).json({ error: "Bad request", message: err.message });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
      return res.status(400).json({
        error: "Validation failed",
        details: [
          { field: "confirmPassword", message: "Passwords do not match" },
        ],
      });
    }

    const result = await AuthService.resetPassword(
      req.params.token as string,
      password,
    );
    res.status(200).json(result);
  } catch (error) {
    const err = error as Error;
    if (
      err.message === "Invalid token" ||
      err.message === "Link already used"
    ) {
      return res.status(410).json({
        error: "Link already used",
        message: "Request a new reset link.",
      });
    }
    if (err.message === "Link expired") {
      return res.status(410).json({
        error: "Link expired",
        message: "Password reset links are valid for 15 minutes only.",
      });
    }
    res.status(400).json({ error: "Bad request", message: err.message });
  }
};
