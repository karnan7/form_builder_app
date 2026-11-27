import express from "express";
import cors from "cors";
import { env } from "./config/env.ts";
import { errorHandler } from "./middleware/errorHandler.ts";
import { uptime } from "node:process";

const app = express();
app.disable("x-powered-by");

app.use(
  cors({
    origin: env.clientUrls,
    credentials: true,
  }),
);
app.use(express.json({ limit: "5mb" }));

app.get("/api/health", (_req, res) =>
  res.json({ success: true, message: "Api is healthy", uptime: uptime() }),
);

app.use(errorHandler);

app.listen(env.port, () => console.log(`Server Listneing on PORT ${env.port}`));
