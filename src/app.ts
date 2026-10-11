import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRoutes from "./modules/auth/auth.routes";
import outstandingPaymentRoutes from "./modules/outstanding-payment/outstanding-payment.routes";
import { errorMiddleware } from "./middleware/error.middleware";
import { sendError } from "./utils/response";

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/payments", outstandingPaymentRoutes);

// Handle unknown routes.
app.use((req, res) => {
  return sendError(res, 404, "Route not found.");
});

// Always register error middleware after routes.
app.use(errorMiddleware);

export default app;
