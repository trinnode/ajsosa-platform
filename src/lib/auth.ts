import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import { sendTransactionalEmail } from "@/lib/mailer";

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined),
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendTransactionalEmail({
        to: user.email,
        subject: "Verify your AJSOSA account",
        html: `<main style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#261a32"><p style="letter-spacing:3px;font-size:11px">AJSOSA MEMBERSHIP</p><h1 style="font-family:Georgia,serif;font-weight:normal">One community.<br/>A place for you.</h1><p>Confirm your email address to continue creating your AJSOSA account.</p><p><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 20px;background:#2c1d3b;color:#fff;text-decoration:none">Verify email address</a></p><p style="font-size:12px;color:#777">If you did not create this account, you can ignore this message.</p></main>`,
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
  },
});
