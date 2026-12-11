import "./globals.css";

export const metadata = {
  title: "AlgoAnalysis — NIFTY 50 Points Contribution",
  description: "NIFTY 50 stock points contributions and percentage changes powered by /api/nifty50points",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
