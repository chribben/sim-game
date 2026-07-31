export const metadata = {
  title: "Swell",
  description:
    "A desktop 3D ocean-swimming experience with steerable movement and adjustable waves.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#071521" }}>{children}</body>
    </html>
  );
}
