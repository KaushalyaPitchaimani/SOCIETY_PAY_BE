import { Request, Response } from "express";

import * as AuthService from "./auth.service";

import { sendSuccess, sendError } from "../../utils/response";

export const register = async (req: Request, res: Response) => {
  try {
    const user = await AuthService.registerUser(req.body);

    return sendSuccess(
      res,
      201,
      "Registration successful! Please check your email to verify your account.",
      user,
    );
  } catch (error) {
    const err = error as Error;

    if (err.message === "Room already registered") {
      return sendError(
        res,
        409,
        `Room ${req.body.roomNumber} is already registered.`,
      );
    }

    if (err.message === "Email already registered") {
      return sendError(res, 409, "An account with this email already exists.");
    }

    return sendError(res, 500, "Something went wrong.");
  }
};

export const verify = async (req: Request, res: Response) => {
  try {
    await AuthService.verifyEmail(req.params.token as string);

    return sendSuccess(
      res,
      200,
      "Email verified successfully! You can now log in.",
    );
  } catch (error) {
    const err = error as Error;

    if (err.message === "Invalid token") {
      return sendError(res, 404, "Invalid verification link.");
    }

    if (err.message === "Link already used") {
      return sendError(
        res,
        410,
        "This link has already been used. Please log in.",
      );
    }

    if (err.message === "Link expired") {
      return sendError(
        res,
        410,
        "This verification link has expired. Please register again.",
      );
    }

    return sendError(res, 500, "Something went wrong.");
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { user, token } = await AuthService.loginUser(req.body);

    res.cookie("jwt", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: "strict",
    });

    return sendSuccess(res, 200, "Login successful.", user);
  } catch (error) {
    const err = error as Error;

    if (err.message === "Invalid credentials") {
      return sendError(res, 401, "Email or password is incorrect.");
    }

    if (err.message === "Email not verified") {
      return sendError(res, 403, "Please verify your email before logging in.");
    }

    if (err.message === "Account disabled") {
      return sendError(
        res,
        403,
        "Your account has been disabled. Contact the admin.",
      );
    }

    return sendError(res, 500, "Something went wrong.");
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.jwt;

    if (token) {
      await AuthService.logoutUser(token);
    }

    res.clearCookie("jwt");

    return sendSuccess(res, 200, "Logged out successfully.");
  } catch {
    return sendError(res, 500, "Unable to logout.");
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    await AuthService.forgotPassword(req.body.email);

    return sendSuccess(
      res,
      200,
      "If an account with that email exists, a reset link has been sent.",
    );
  } catch {
    return sendError(res, 500, "Something went wrong.");
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    await AuthService.resetPassword(
      req.params.token as string,
      req.body.password,
    );

    return sendSuccess(
      res,
      200,
      "Password reset successful! You can now log in.",
    );
  } catch (error) {
    const err = error as Error;

    if (err.message === "Invalid token") {
      return sendError(res, 404, "Invalid password reset link.");
    }

    if (err.message === "Link already used") {
      return sendError(
        res,
        410,
        "This link has already been used. Request a new reset link.",
      );
    }

    if (err.message === "Link expired") {
      return sendError(
        res,
        410,
        "This link has expired. Password reset links are valid for 15 minutes.",
      );
    }

    return sendError(res, 500, "Something went wrong.");
  }
};
