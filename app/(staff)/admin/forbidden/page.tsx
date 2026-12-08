import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export const metadata = { title: "Sin permiso" };

export default function Forbidden() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="font-display text-3xl">No tienes permiso para esta sección</h1>
      <p className="mt-3 text-muted">Si necesitas acceso, pídelo al propietario o a un administrador.</p>
      <Link href="/admin" className={buttonClass("primary", "md", "mt-8")}>Volver al inicio</Link>
    </div>
  );
}
