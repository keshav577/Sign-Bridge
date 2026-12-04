import { Suspense } from "react";
import SignupForm from "../../components/SignupForm";

export const metadata = { title: "Signup | SignBridge" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
