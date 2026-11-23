import { PageHeader } from "@/components/page-header";
import { StatsClient } from "./stats-client";

export default function StatsPage() {
  return (
    <div className="flex-1">
      <PageHeader
        title="My Stats"
        description="Every account, week over week. Saved each Monday morning"
      />
      <StatsClient />
    </div>
  );
}
