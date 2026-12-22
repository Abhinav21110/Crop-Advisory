import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCode } from "./codes";
export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 86400 },
  pages: { signIn: "/account", error: "/account" },
  providers: [
    Credentials({
      id: "otp",
      name: "Email code",
      credentials: { email: { type: "email" }, code: { type: "text" } },
      async authorize(credentials) {
        const user = await verifyCode(credentials.email, credentials.code);
        return user ? { id: user.id, email: user.email } : null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
