import { BreadcrumbsSchema } from "@/components/structured-data";
import { EventRegisterClient } from "@/components/events/event-register-client";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata("/events/register");

type EventRegisterPageProps = {
  searchParams: Promise<{ event?: string | string[] }>;
};

export default async function EventRegisterPage({
  searchParams,
}: EventRegisterPageProps) {
  const params = await searchParams;
  const raw = Array.isArray(params.event) ? params.event[0] : params.event;

  return (
    <>
      <BreadcrumbsSchema path="/events/register" />
      <EventRegisterClient initialEventSlug={raw?.trim()} />
    </>
  );
}
