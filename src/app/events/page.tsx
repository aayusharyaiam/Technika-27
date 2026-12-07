import { createPageMetadata } from "@/lib/seo";
import { BreadcrumbsSchema } from "@/components/structured-data";
import { EventsExperience } from "@/components/events/events-experience";

export const metadata = createPageMetadata("/events");

export default function EventsPage() {
  return (
    <>
      <BreadcrumbsSchema path="/events" />
      <EventsExperience />
    </>
  );
}
