import { Suspense } from "react";
import ForgotPasswordForm from "../../components/ForgotPasswordForm";

export const metadata = { title: "Forgot Password | SignBridge" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
