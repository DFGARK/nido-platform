"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { passwordSignIn } from "@/features/auth/actions";

export function PasswordLoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(passwordSignIn, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Correo" required>{(p) => <input {...p} name="email" type="email" autoComplete="username" className={inputClass} />}</Field>
      <Field label="Contraseña" required>{(p) => <input {...p} name="password" type="password" autoComplete="current-password" className={inputClass} />}</Field>
      {state?.error && <p role="alert" className="text-sm text-danger">Correo o contraseña incorrectos.</p>}
      <Button type="submit" loading={pending} className="w-full" size="lg">Ingresar</Button>
    </form>
  );
}
