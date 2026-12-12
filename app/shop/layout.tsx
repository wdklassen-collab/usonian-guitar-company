import type { Metadata } from "next";
import "./shop.css";

export const metadata: Metadata = {
  title: "Usonian Guitar Co. | Test Shop",
  robots: { index: false, follow: false },
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <>
    <header className="site-header">
      <a className="brand brand-logo" href="/"><img src="/usonian-wordmark.svg" alt="Usonian Guitar Co." /></a>
      <nav aria-label="Shop navigation"><a href="/shop/">Test Shop</a><a href="/products-services/">Products &amp; Services</a></nav>
    </header>
    <main className="shop-shell">{children}</main>
  </>;
}
