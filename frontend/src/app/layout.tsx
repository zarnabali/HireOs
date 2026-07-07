import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "HireOS — AI Hiring Platform",
  description:
    "HireOS is an intelligent AI hiring platform. AI career coaching for candidates, AI-powered screening and ranking for recruiters.",
  keywords: ["hiring", "AI recruiter", "career coach", "job search", "resume analysis"],
  openGraph: {
    title: "HireOS — AI Hiring Platform",
    description: "Find jobs faster. Hire smarter. Powered by AI.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#000000" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
