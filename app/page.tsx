import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getUserLeagues } from "@/lib/data";

// Entry router: not logged in -> /login; admin -> /admin; fresh account ->
// /welcome (onboarding); logged in with a league -> /today; otherwise -> /create.
export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (isAdmin(user)) redirect("/admin");
  if (user.onboarded === false) redirect("/welcome");
  redirect((await getUserLeagues(user.id)).length > 0 ? "/today" : "/create");
}
