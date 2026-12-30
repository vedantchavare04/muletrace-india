import "@fontsource-variable/inter-tight";
import "@fontsource/pixelify-sans";
import "@fontsource/ibm-plex-mono";
import "./globals.css";

export const metadata = { title: "MuleTrace India", description: "Trace mule-account rings for investigator review." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
