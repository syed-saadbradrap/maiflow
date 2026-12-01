import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" subtitle="Start a new organization workspace">
      <SignupForm />
    </AuthShell>
  );
}
