import { createPageMetadata } from "@/lib/seo";
import { BreadcrumbsSchema } from "@/components/structured-data";
import { BackLink, SoonBadge } from "@/components/coming-soon";
import { Eyebrow } from "@/components/ornaments";
import { Reveal } from "@/components/reveal";
import { BitPortalGuard } from "@/components/bit-portal-guard";
import { Users } from "lucide-react";

export const metadata = createPageMetadata("/delegate-group-registration");

export default function DelegateGroupRegistrationPage() {
  return (
    <BitPortalGuard portal="delegate">
      <div className="inner-page">
        <BreadcrumbsSchema path="/delegate-group-registration" />
        <div className="shell">
          <Reveal className="inner-hero centered">
            <Eyebrow>College Contingent</Eyebrow>
            <div className="coming-soon-icon">
              <Users size={64} strokeWidth={1} />
            </div>
            <h1>
              Group
              <br />
              <em>Registration</em>
            </h1>
            <p>
              Register your whole college contingent together —
              <br />
              group registration opening soon.
            </p>
            <SoonBadge>Group registration coming soon</SoonBadge>
            <BackLink />
          </Reveal>
        </div>
      </div>
    </BitPortalGuard>
  );
}
