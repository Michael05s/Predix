import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      balance?: number;
      totalPnl?: number;
      totalBets?: number;
      winRate?: number;
      username?: string;
    } & DefaultSession["user"];
  }
}
