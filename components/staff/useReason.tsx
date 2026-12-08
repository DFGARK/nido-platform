"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

/** Accessible modal that asks for a required reason. Returns [ask, dialogElement]. */
export function useReason(): [(title: string, help?: string) => Promise<string | null>, React.ReactNode] {
  const [req, setReq] = useState<{ title: string; help?: string; resolve: (v: string | null) => void } | null>(null);
  const [text, setText] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (req) ref.current?.showModal(); else ref.current?.close(); }, [req]);
  const ask = useCallback((title: string, help?: string) => new Promise<string | null>((resolve) => { setText(""); setReq({ title, help, resolve }); }), []);
  const done = (v: string | null) => { req?.resolve(v); setReq(null); };
  const el = (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); done(null); }} aria-labelledby="reason-title"
      className="m-auto w-[min(92vw,440px)] rounded-[24px] border border-line bg-surface p-6 text-text shadow-lift backdrop:bg-ink/40">
      {req && (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) done(text.trim()); }}>
          <h2 id="reason-title" className="font-display text-2xl">{req.title}</h2>
          {req.help && <p className="mt-1 text-sm text-muted">{req.help}</p>}
          <label className="mt-4 block text-sm font-medium" htmlFor="reason-text">Motivo</label>
          <textarea id="reason-text" autoFocus required rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-line-strong bg-warm-white p-3 focus:border-forest focus:outline-none" />
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => done(null)}>Cancelar</Button>
            <Button type="submit" disabled={!text.trim()}>Confirmar</Button>
          </div>
        </form>
      )}
    </dialog>
  );
  return [ask, el];
}
