import { redirect } from "next/navigation";
import { NidoLogo } from "@/components/branding/Logo";
import { PasswordLoginForm } from "@/components/staff/PasswordLoginForm";
import { demoSignIn } from "@/features/auth/actions";
import { getSession } from "@/lib/auth/session";
import { authBackend, env } from "@/lib/env";

export const metadata = { title: "Ingresar" };

const DEMO = [
  { role: "owner", name: "Propietario", hint: "Acceso total" },
  { role: "admin", name: "Administrador", hint: "Operación y configuración" },
  { role: "kitchen", name: "Cocina", hint: "Pantalla de cocina" },
  { role: "waiter", name: "Mesero", hint: "Mesas y servicio" },
  { role: "cashier", name: "Caja", hint: "Cobros y caja" },
  { role: "reception", name: "Recepción", hint: "Playroom y reservaciones" },
  { role: "editor", name: "Editor de contenido", hint: "Sitio web" },
];

const ERRORS: Record<string, string> = {
  no_staff: "Tu usuario no tiene acceso al personal de Nido. Pide a un administrador que te invite.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const session = await getSession();
  if (session?.staff && !error) redirect(next && next.startsWith("/") ? next : "/admin");
  const demo = authBackend() === "demo" && env.stage !== "production";
  return (
    <main className="paper flex min-h-dvh items-center justify-center p-5">
      <div className="w-full max-w-xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <NidoLogo />
          <h1 className="font-display mt-6 text-3xl">Nido Business</h1>
          <p className="mt-1 text-muted">Acceso exclusivo para el personal</p>
        </div>
        {error && <p role="alert" className="mb-4 rounded-2xl bg-[#f6e1de] p-4 text-sm text-danger">{ERRORS[error] ?? "No fue posible iniciar sesión."}</p>}
        <div className="rounded-[28px] border border-line bg-surface p-6 shadow-soft sm:p-8">
          {demo ? (
            <>
              <p className="mb-1 inline-flex rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-warning">Modo demostración</p>
              <p className="mb-5 text-sm text-muted">Elige un rol ficticio para explorar el sistema. Este acceso no existe en producción.</p>
              <form action={demoSignIn} className="grid gap-2 sm:grid-cols-2">
                <input type="hidden" name="next" value={next ?? ""} />
                {DEMO.map((d) => (
                  <button key={d.role} name="role" value={d.role}
                    className="rounded-2xl border border-line bg-warm-white p-4 text-left transition-colors hover:border-forest hover:bg-sage/15 focus-visible:outline-2 focus-visible:outline-forest">
                    <span className="block font-medium">{d.name}</span>
                    <span className="text-sm text-muted">{d.hint}</span>
                  </button>
                ))}
              </form>
            </>
          ) : <PasswordLoginForm next={next ?? ""} />}
        </div>
      </div>
    </main>
  );
}
