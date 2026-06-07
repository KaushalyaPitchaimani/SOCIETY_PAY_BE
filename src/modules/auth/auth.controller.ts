import { Request, Response } from "express";
import * as AuthService from "./auth.service";

type RegisterBody = {
  name: string;
  email: string;
  roomNumber: string;
  mobile: string;
  password: string;
};

type LoginBody = {
  email: string;
  password: string;
};

type ForgotPasswordBody = {
  email: string;
};

type ResetPasswordBody = {
  password: string;
};

type TokenParams = {
  token: string;
};

export const register = async (
  req: Request<{}, {}, RegisterBody>,
  res: Response,
) => {
  try {
    const result = await AuthService.registerUser(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

export const verify = async (req: Request<TokenParams>, res: Response) => {
  try {
    const result = await AuthService.verifyEmail(req.params.token);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

export const login = async (req: Request<{}, {}, LoginBody>, res: Response) => {
  try {
    const { token } = await AuthService.loginUser(req.body);

    res.cookie("token", token, {
      httpOnly: true,
    });

    res.json({ message: "Login successful" });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

export const logout = (req: Request, res: Response) => {
  res.clearCookie("token");
  res.json({ message: "Logged out" });
};

export const forgotPassword = async (
  req: Request<{}, {}, ForgotPasswordBody>,
  res: Response,
) => {
  try {
    const result = await AuthService.forgotPassword(req.body.email);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

export const resetPassword = async (
  req: Request<TokenParams, {}, ResetPasswordBody>,
  res: Response,
) => {
  try {
    const result = await AuthService.resetPassword(
      req.params.token,
      req.body.password,
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};
