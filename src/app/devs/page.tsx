import { createPageMetadata } from "@/lib/seo";
import { BreadcrumbsSchema } from "@/components/structured-data";
import { DevsExperience } from "@/components/devs/devs-experience";

export const metadata = createPageMetadata("/devs");

export default function DevelopersPage() {
  return (
    <>
      <BreadcrumbsSchema path="/devs" />
      <DevsExperience />
    </>
  );
}
