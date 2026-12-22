import { BreadcrumbsSchema } from "@/components/structured-data";
import { TimelineExperience } from "@/components/timeline/timeline-experience";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata("/timeline");

export default function TimelinePage() {
  return (
    <>
      <BreadcrumbsSchema path="/timeline" />
      <TimelineExperience />
    </>
  );
}
