import GitHub from "next-auth/providers/github";
import type { NextAuthConfig } from "next-auth";

const IS_PROD = process.env.NODE_ENV === "production";
const SECURE_COOKIE_PREFIX = IS_PROD ? "__Secure-" : "";

// Edge-safe NextAuth config. Imported by both src/lib/auth.ts (Node-side
// handlers) and src/middleware.ts (Edge runtime). Must NOT pull in any
// Node-only APIs — keep this file free of adapters, db clients, jose, etc.
export const authConfig = {
  providers: [
    GitHub({
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
    }),
  ],
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  trustHost: true,
  useSecureCookies: IS_PROD,
  cookies: {
    sessionToken: {
      name: `${SECURE_COOKIE_PREFIX}authjs.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: IS_PROD,
      },
    },
  },
  callbacks: {
    async signIn({ profile }) {
      const allowedUser = process.env.ALLOWED_GITHUB_USER;
      if (!allowedUser) {
        throw new Error("ALLOWED_GITHUB_USER env var is required");
      }
      const secret = process.env.NEXTAUTH_SECRET;
      if (!secret || secret.length < 32) {
        throw new Error("NEXTAUTH_SECRET env var is required and must be at least 32 chars");
      }
      const login = (profile as { login?: string } | undefined)?.login;
      return login === allowedUser;
    },
    async jwt({ token, profile }) {
      if (profile) {
        token.login = (profile as { login?: string }).login;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.login) {
        (session.user as { login?: string }).login = token.login as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/signin",
  },
} satisfies NextAuthConfig;
