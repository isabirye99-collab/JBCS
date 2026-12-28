import Image from "next/image";

const navItems = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Products", href: "/products" },
  { label: "Pricing", href: "/pricing" },
  { label: "Technology", href: "/technology" },
  { label: "Contact", href: "/contact" },
] as const;

type PublicPage = (typeof navItems)[number]["label"];

export default function PublicSiteHeader({ active }: { active: PublicPage }) {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Johden home">
        <Image
          src="/johden-logo.svg"
          alt="Johden Business Consultancy Services"
          width={290}
          height={98}
          priority
        />
      </a>
      <nav className="desktop-nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={active === item.label ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <a className="button button-primary header-cta" href="https://finance.johden.com/login?next=%2Fworkspace%2Ffinance">
        Sign in
      </a>
    </header>
  );
}
