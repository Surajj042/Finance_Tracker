import { redirect } from "next/navigation";

export default function PrivacySecurityRedirect() {
  redirect("/settings/privacy-security");
}
