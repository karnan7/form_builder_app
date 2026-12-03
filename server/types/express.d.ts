declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: { sub: string };
      validated?: { body?: unknown; params?: unknown; query?: unknown };
    }
  }
}
export {};
