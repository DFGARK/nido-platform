import localFont from "next/font/local";

export const fraunces = localFont({
  src: [
    { path: "../app/fonts/fraunces-latin-full-normal.woff2", style: "normal" },
    { path: "../app/fonts/fraunces-latin-full-italic.woff2", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  weight: "100 900",
});

export const dmSans = localFont({
  src: [
    { path: "../app/fonts/dm-sans-latin-opsz-normal.woff2", style: "normal" },
    { path: "../app/fonts/dm-sans-latin-opsz-italic.woff2", style: "italic" },
  ],
  variable: "--font-dm-sans",
  display: "swap",
  weight: "100 1000",
});
