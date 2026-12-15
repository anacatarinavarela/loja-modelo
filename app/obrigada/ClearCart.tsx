"use client";

import { useEffect } from "react";

export default function ClearCart() {
  useEffect(() => { try { localStorage.removeItem("loja-carrinho"); } catch {} }, []);
  return null;
}
