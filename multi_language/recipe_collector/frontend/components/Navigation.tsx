import Link from "next/link";

export default function Navigation() {
  return (
    <nav className="topNav" aria-label="Main navigation">
      <Link href="/" className="brandLink">Rabeas Recipes</Link>
      <div className="navLinks">
        <Link href="/add">Add</Link>
        <Link href="/recipes">Recipes</Link>
        <Link href="/shopping-list">List</Link>
      </div>
    </nav>
  );
}
