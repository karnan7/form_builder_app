import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.ts";
import { errorHandler, notFound } from "./middleware/errorHandler.ts";
import { uptime } from "node:process";
import routes from "./routes/index.ts";

const app = express();
app.disable("x-powered-by");

// Opt-in, because trusting X-Forwarded-For when nothing sets it lets a client
// write its own address into `req.ip` — which the rate limiter keys on and
// every session row records. Set TRUST_PROXY to the number of proxies that
// actually sit in front (1 on Render), and leave it 0 anywhere direct.
if (env.trustProxy > 0) {
  app.set("trust proxy", env.trustProxy);
}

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

// TEMPORARY: xff/ip are here to work out how many proxies sit in front of this
// process. Count the comma-separated entries in `xff`, set TRUST_PROXY to that,
// confirm `ip` is your own public address, then delete these two fields.
app.get("/api/health", (req, res) =>
  res.json({
    success: true,
    message: "Api is healthy",
    uptime: uptime(),
    xff: req.headers["x-forwarded-for"],
    ip: req.ip,
  }),
);
app.use("/api", routes);

// Keep these last — every route must be registered above them
app.use(notFound);
app.use(errorHandler);

export default app;
