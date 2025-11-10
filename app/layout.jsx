export const metadata = {
  title: "Tacksamhetsstund",
  description: "Automatiserad 6s video av tacksamhet"
};

import "./globals.css";

export default function RootLayout({ children }) {
  return (
    <html lang="sv">
      <body>{children}</body>
    </html>
  );
}
