import jwt from "jsonwebtoken";

export const signToken = (payload: string | object | Buffer) => {
  return jwt.sign(payload, process.env.JWT_SECRET!, {
    expiresIn: "7d",
  });
};
