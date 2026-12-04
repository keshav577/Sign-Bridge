import { Suspense } from "react";
import ResetPasswordForm from "../../components/ResetPasswordForm";

export const metadata = { title: "Reset Password | SignBridge" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
