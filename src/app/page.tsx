import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";

export default async function Home() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role === "super_admin") {
    redirect("/md/dashboard");
  } else if (user.role === "admin") {
    redirect("/admin/dashboard");
  } else if (user.role === "employee") {
    redirect("/employee/dashboard");
  }

  redirect("/login");
}
