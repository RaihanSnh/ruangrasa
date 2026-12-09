import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthForm } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(nextParam: string | string[] | undefined) {
  const value = typeof nextParam === "string" ? nextParam : "";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

async function RegisterContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const destination = safeNextPath(params.next);

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      redirect(destination);
    }
  }

  return <AuthForm mode="register" />;
}

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <Suspense>
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}
