import { redirect } from "next/navigation";

export default function LegacyRustFretboard() {
  redirect("/fretboard-generator/?engine=rust");
}
