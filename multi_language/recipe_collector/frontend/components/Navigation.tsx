"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isLoggedIn, logout } from "@/lib/auth";

export default function Navigation() {
  const path = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setSignedIn(isLoggedIn()), [path]);
  const links = [["/recipes", "Rezepte"], ["/shopping-list", "Einkaufsliste"], ["/add", "Hinzufügen"]];
  return <><nav className="topNav" aria-label="Hauptnavigation"><Link href="/" className="brandLink">Rabeas Rezepte</Link><div className="navLinks">{links.map(([href, label]) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</Link>)}</div><div className="accountNav">{signedIn ? <><Link href="/settings">Daten</Link><button onClick={() => { void logout().catch((reason) => setError(reason.message)); }}>Abmelden</button></> : <Link href="/login">Anmelden</Link>}</div></nav>{error && <p role="alert">{error}</p>}<nav className="bottomNav" aria-label="Mobile Navigation">{links.map(([href, label], index) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}><span aria-hidden="true">{["▤", "☑", "+"][index]}</span>{label}</Link>)}</nav></>;
}
