import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import MemberProfileForm from "@/components/registration/member-profile-form";

export default async function MemberProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const existing = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });
  if (existing) redirect("/portal");
  const fields = await prisma.registrationField.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, key: true, label: true, type: true, required: true, helpText: true, options: true } });
  const customFields = fields.map(field => ({ ...field, options: Array.isArray(field.options) ? field.options.filter((option): option is string => typeof option === "string") : [] }));

  return <main className="auth-shell">
    <Link href="/" className="auth-back">AJSOSA public website ↗</Link>
    <section className="auth-card">
      <div className="auth-symbol">A</div>
      <span className="eyebrow">MEMBERSHIP APPLICATION · STEP TWO</span>
      <h1>Tell us where<br/><em>you belong.</em></h1>
      <p>Your account is verified. Add your graduating set and contact details to create your membership application.</p>
      <MemberProfileForm fields={customFields}/>
      <small className="auth-privacy">Your application remains pending until the required registration payment and association approvals are complete.</small>
    </section>
  </main>;
}
