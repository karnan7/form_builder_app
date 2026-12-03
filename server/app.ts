import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.ts";
import { errorHandler, notFound } from "./middleware/errorHandler.ts";
import { uptime } from "node:process";
import routes from "./routes/index.ts";

const app = express();
app.disable("x-powered-by");

app.use(
  cors({
    origin: env.clientUrls,
    credentials: true,
  }),
);
app.use(express.json({ limit: "5mb" }));

// Populates req.cookies, which is how /auth/refresh and /auth/logout read the
// refresh token — it arrives as an httpOnly cookie, never in the body.
// Unsigned: the value is a 256-bit random token verified against the sessions
// table, so a cookie signature would add nothing.
app.use(cookieParser());

app.get("/api/health", (_req, res) =>
  res.json({ success: true, message: "Api is healthy", uptime: uptime() }),
);
app.use("/api", routes);

// Keep these last — every route must be registered above them
app.use(notFound);
app.use(errorHandler);

export default app;
