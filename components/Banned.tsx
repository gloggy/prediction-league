import { logout } from "@/app/actions";

// Banned users can log in but see nothing (spec). Shown on every authed screen.
export function Banned() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold">החשבון שלך הושעה</h1>
      <p className="text-muted">אין לך גישה לתוכן כרגע.</p>
      <form action={logout}>
        <button className="btn-ghost" type="submit">התנתק</button>
      </form>
    </main>
  );
}
