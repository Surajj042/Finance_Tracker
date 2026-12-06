import { redirect } from "next/navigation";

export default function ConnectedAccountsRedirect() {
  redirect("/settings/connected-accounts");
}
