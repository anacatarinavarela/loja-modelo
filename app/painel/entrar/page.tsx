"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export default function Entrar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");
  const [semAcesso, setSemAcesso] = useState(false);
  useEffect(() => { setSemAcesso(new URLSearchParams(window.location.search).get("motivo") === "sem-acesso"); }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) return setState("error");
    router.replace("/painel");
    router.refresh();
  }

  return (
    <main className="auth">
      <div className="card">
        <span className="logo" style={{ color: "var(--b)" }}>A minha loja</span>
        <h1 style={{ fontSize: "1.8rem" }}>Painel da loja</h1>
        <p className="muted">Entra para gerires os produtos e as encomendas.</p>
        {semAcesso && <p className="err">Este email não tem acesso ao painel da loja.</p>}
        <form onSubmit={onSubmit}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password">Palavra-passe</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn" disabled={state === "sending"}>{state === "sending" ? "A entrar…" : "Entrar"}</button>
          {state === "error" && <p className="err">Email ou palavra-passe errados.</p>}
        </form>
        <a href="/" className="muted" style={{ fontSize: ".9rem" }}>← Voltar à loja</a>
      </div>
    </main>
  );
}
