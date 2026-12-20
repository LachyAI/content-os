import { PageHeader } from "@/components/page-header";
import { AccountsClient } from "./accounts-client";

export default function AccountsPage() {
  return (
    <div className="flex-1">
      <PageHeader
        title="Brands & accounts"
        description="Every brand, every account it posts to, what makes the posts, and the reach each one gets"
      />
      <AccountsClient />
    </div>
  );
}
