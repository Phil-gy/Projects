"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isLoggedIn, logout } from "@/lib/auth";
import ThemeToggle from "@/components/ThemeToggle";

export default function Navigation() {
  const path = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setSignedIn(isLoggedIn()), [path]);
  const links = [["/recipes", "Recipes"], ["/shopping-list", "Shopping list"], ["/add", "Add"]];
  return <><nav className="topNav" aria-label="Main navigation"><Link href="/" className="brandLink">Rabeas Recipes</Link><div className="navLinks">{links.map(([href, label]) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</Link>)}</div><div className="accountNav"><ThemeToggle />{signedIn ? <><Link href="/settings">Data</Link><button onClick={() => { void logout().catch((reason) => setError(reason.message)); }}>Log out</button></> : <Link href="/login">Log in</Link>}</div></nav>{error && <p role="alert">{error}</p>}<nav className="bottomNav" aria-label="Mobile navigation">{links.map(([href, label], index) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}><span aria-hidden="true">{["▤", "☑", "+"][index]}</span>{label}</Link>)}</nav></>;
}
