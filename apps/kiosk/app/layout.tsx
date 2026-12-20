import "@fontsource-variable/dm-sans";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600-italic.css";
import "./ui.css";
const base = process.env.NEXT_PUBLIC_PAGES === "1" ? "/barber-mirror" : "";
export const metadata = {
  title: "The Barber Mirror",
  description:
    "Preview fades, Afros, braids and locs on four photos and plan your next visit to the barber.",
  manifest: base + "/manifest.webmanifest",
  icons: { icon: base + "/icon.svg", apple: base + "/icon-192.png" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111111",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
