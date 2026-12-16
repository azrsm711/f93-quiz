import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";

/** The quiz has no accounts: the tRPC context only carries the request and response. */
export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  return { req: opts.req, res: opts.res };
}
