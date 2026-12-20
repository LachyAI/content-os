import { PageHeader } from "@/components/page-header";
import { PostsClient } from "./posts-client";

export default function PostsPage() {
  return (
    <div className="flex-1">
      <PageHeader
        title="What's working"
        description="Every published post ranked inside its own account, and the patterns behind the winners"
      />
      <PostsClient />
    </div>
  );
}
