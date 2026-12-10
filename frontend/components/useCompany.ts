"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

/** Название предприятия из профиля (/api/config/profile); обновляется при сохранении профиля. */
export function useCompany(): string {
  const [name, setName] = useState("");
  useEffect(() => {
    const load = () =>
      fetch(`${API}/api/config/profile`)
        .then((r) => r.json())
        .then((d) => setName(d.company_name ?? ""))
        .catch(() => {});
    load();
    window.addEventListener("hse-profile-changed", load);
    return () => window.removeEventListener("hse-profile-changed", load);
  }, []);
  return name;
}
