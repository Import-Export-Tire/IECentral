import { redirect } from "next/navigation";

export default function CredentialsSettingsRedirect() {
  redirect("/tools/vault");
}
