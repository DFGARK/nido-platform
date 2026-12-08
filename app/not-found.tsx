import Link from "next/link";
import "./globals.css";

/** Fallback for paths outside any locale (rare: the proxy redirects most to /es). */
export default function RootNotFound() {
  return (
    <html lang="es">
      <body className="flex min-h-dvh items-center justify-center bg-[#faf6ef] p-8 text-center font-sans">
        <div>
          <h1 className="text-3xl">Página no encontrada · Page not found</h1>
          <p className="mt-4"><Link className="underline" href="/es">Ir al inicio</Link> · <Link className="underline" href="/en">Go home</Link></p>
        </div>
      </body>
    </html>
  );
}
