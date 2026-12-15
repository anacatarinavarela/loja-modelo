"use client";

import { useTransition } from "react";
import { markShipped } from "../actions";

export default function ShipButton({ id, shipped }: { id: string; shipped: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className={shipped ? "btn line small" : "btn small"} style={{ justifySelf: "start" }} disabled={pending}
      onClick={() => start(() => markShipped(id, !shipped))}>
      {shipped ? "Desfazer: ainda não foi enviada" : "Marcar como enviada"}
    </button>
  );
}
