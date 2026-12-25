import Link from "next/link"
import { Zap } from "lucide-react"

const footerLinks = {
  Product: [
    { label: "Product", href: "#product" },
    { label: "How it works", href: "#how-it-works" },
    { label: "Pricing", href: "#pricing" },
  ],
}

export function Footer() {
  return (
    <footer className="border-t border-border py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col page-sm:flex-row page-sm:justify-between gap-10 mb-12">
          {/* Brand */}
          <div className="col-span-2 page-md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <Zap aria-hidden="true" className="size-7 text-primary" />
              <span className="font-bold text-foreground">Levercast</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
              Write, review and publish text posts for LinkedIn and X.
            </p>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([group, links]) => (
            <div key={group}>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-4">
                {group}
              </p>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-border pt-8 flex flex-col page-sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Levercast. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
