import { notFound } from "next/navigation";

/** Unknown localized paths render the localized not-found page inside the site layout. */
export default function CatchAll() {
  notFound();
}
