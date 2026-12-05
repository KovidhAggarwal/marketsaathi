import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser, type User } from "./db";

// Demo login: a random id in a cookie. Replace with Supabase Auth before launch.
const COOKIE = "ms_uid";

export async function currentUserId() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function setUserCookie(id: string) {
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function clearUserCookie() {
  (await cookies()).delete(COOKIE);
}

/** For pages that need a signed-up user: sends everyone else to onboarding. */
export async function requireUser(): Promise<User> {
  const user = await getUser(await currentUserId());
  if (!user) redirect("/start");
  return user;
}
