import "./style.css";
export const metadata = {
  title: "Vouch · Cold chain",
  description: "Check a delivery or explore a simulated cold chain.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/mark.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
