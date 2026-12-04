import { Suspense } from "react";
import LoginForm from "../../components/LoginForm";

export const metadata = { title: "Login | SignBridge" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
