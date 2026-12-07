import Link from "next/link";
import { Mascot } from "@/components/Mascot";

// Friendly 404 for unknown URLs.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <Mascot pose="shrug" size={130} float fallbackEmoji="🤷" />
      <div>
        <h1 className="text-2xl font-extrabold">הדף לא נמצא</h1>
        <p className="mt-1 text-sm text-muted">הקישור שגוי, או שהדף כבר לא קיים.</p>
      </div>
      <Link href="/" className="btn-brand">למסך הראשי</Link>
    </main>
  );
}
