"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BedDouble,
  Bus,
  ChevronRight,
  Crown,
  Feather,
  Loader2,
  Moon,
  Palette,
  ParkingCircle,
  Shield,
  ShieldCheck,
  Sparkles,
  Theater,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Divider, Eyebrow } from "@/components/ornaments";
import { Reveal } from "@/components/reveal";
import styles from "@/components/alumni-registry.module.css";
import { delegateConfig, groupPayableCount } from "@/lib/delegate/config";
import { EMPTY_USER_STATUS, type DelegateUserStatus } from "@/lib/delegate/status";
import { loadUserStatus, withRetries } from "@/lib/delegate/user-status";
import { DelegateChamber, Letter, Parchment, ParchmentNotice, StatusUnavailable, WaxSeal } from "./delegate-chamber";
import { FeeLedger } from "./fee-ledger";
import ds from "./delegate.module.css";

const PERKS = [
  { Icon: Sparkles, title: "Pronite access + free events", text: "Pronite entry and full access to every event — free with the delegate pass.", featured: true },
  { Icon: Theater, title: "Immersive audience access", text: "Priority seating across every flagship Technika showcase." },
  { Icon: Bus, title: "Seamless transit", text: "Delegate-only buses on designated BIT Patna routes throughout the fest." },
  { Icon: BedDouble, title: "Stay on campus", text: "Eligibility for on-campus accommodation with delegate hosting support." },
  { Icon: Moon, title: "After-hours entry", text: "Access to every official late-night Technika experience." },
  { Icon: ParkingCircle, title: "Complimentary parking", text: "Reserved parking for personal vehicles across festival venues." },
];

const ACADEMIES = [
  { name: "Beauxbatons", title: "The art of possibility", text: "For the creative technologists, designers, and storytellers who see the world a little differently.", Icon: Palette, color: "blue" },
  { name: "Durmstrang", title: "The courage to compete", text: "For the fearless engineers, roboticists, and digital defenders who rise to every challenge.", Icon: Shield, color: "crimson" },
  { name: "Hogwarts", title: "The spirit of discovery", text: "For the all-round innovators and spirited college contingents ready to make their house proud.", Icon: Trophy, color: "gold" },
];

/** Signed-in visitor's delegate status, to point them at the right flow. */
function useDelegateOverview() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id || "";
  const [attempt, setAttempt] = useState(0);
  // `status: null` = it could not be read.
  const [state, setState] = useState<{ for: string; status: DelegateUserStatus | null }>({
    for: "",
    status: EMPTY_USER_STATUS,
  });

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    withRetries(() => loadUserStatus(userId, signal), signal)
      .catch(() => null)
      .then((status) => {
        if (!signal.aborted) setState({ for: userId, status });
      });
    return () => controller.abort();
  }, [userId, attempt]);

  const loading = authLoading || (Boolean(userId) && state.for !== userId);
  const current = !loading && userId ? state.status : EMPTY_USER_STATUS;
  return {
    signedIn: Boolean(userId),
    loading,
    failed: current === null,
    status: current ?? EMPTY_USER_STATUS,
    retry: () => {
      setState({ for: "", status: EMPTY_USER_STATUS });
      setAttempt((n) => n + 1);
    },
  };
}

/** One way to register; `disabled` cards can't be opened by mouse or keyboard. */
function PassageCard({ href, disabled, Icon, title, text }: {
  href: string;
  disabled: boolean;
  Icon: typeof Users;
  title: string;
  text: string;
}) {
  const content = (
    <>
      <span className={ds.passageIcon}><Icon size={20} /></span>
      <span>
        <h3>{title}</h3>
        <p>{text}</p>
      </span>
      <ChevronRight size={18} />
    </>
  );
  return disabled ? (
    <div className={`${ds.passageCard} ${ds.passageDisabled}`} aria-disabled="true">{content}</div>
  ) : (
    <Link href={href} className={ds.passageCard}>{content}</Link>
  );
}

const inr = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** The 4 + 1 group offer, priced from the same rule as the group page. */
function GroupOffer() {
  const { standard } = delegateConfig.fees;
  return (
    <section className={ds.offer} aria-labelledby="group-offer-title">
      <p className={ds.offerTag}>Group offer</p>
      <h3 id="group-offer-title">Bring 5, pay for 4</h3>
      <p>Every 5th pass in your group is free. The captain pays once for everyone.</p>
      <ul>
        {[5, delegateConfig.maxGroupSize].map((members) => (
          <li key={members}>
            <span>{members} passes</span>
            <s>{inr(members * standard)}</s>
            <b>{inr(groupPayableCount(members) * standard)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PassageParchment() {
  const { signedIn, loading, failed, status, retry } = useDelegateOverview();
  const inRoom = Boolean(status.roomId);
  const confirmed = status.payment === "confirmed";
  // Nothing to choose until we know whether the user already has a group or pass.
  const unknown = loading || failed;

  return (
    <Parchment folio={<><Feather size={13} /> CHOOSE YOUR PASSAGE</>} page="II / XXVII" labelledBy="delegate-passage-title">
      <div className={styles.formHeading}>
        <div>
          <p className={styles.letterKicker}>The delegate pass</p>
          <h2 id="delegate-passage-title">
            Two roads. <em>One conclave.</em>
          </h2>
        </div>
        <Crown size={32} strokeWidth={1} aria-hidden="true" />
      </div>

      {loading ? (
        <ParchmentNotice icon={<Loader2 size={15} className={ds.spin} />}>Consulting the delegate ledger…</ParchmentNotice>
      ) : failed ? (
        <StatusUnavailable onRetry={retry} />
      ) : confirmed ? (
        <ParchmentNotice
          tone="success"
          icon={<ShieldCheck size={15} />}
          action={<Link href={inRoom ? "/delegate-group-registration" : "/delegate-registration"}>View pass</Link>}
        >
          Your delegate pass is paid and verified{inRoom ? " through your group room" : ""}.
        </ParchmentNotice>
      ) : inRoom ? (
        <ParchmentNotice tone="info" icon={<Users size={15} />} action={<Link href="/delegate-group-registration">Open room</Link>}>
          You are {status.isOwner ? "the captain of" : "a member of"} group room {status.roomId}.
        </ParchmentNotice>
      ) : status.payment === "pending" ? (
        <ParchmentNotice tone="warning" icon={<ShieldCheck size={15} />} action={<Link href="/delegate-registration">Continue</Link>}>
          Your delegate payment is pending.
        </ParchmentNotice>
      ) : status.blocked ? (
        <ParchmentNotice tone="info" icon={<ShieldCheck size={15} />}>
          {status.blocked}
        </ParchmentNotice>
      ) : !signedIn ? (
        <ParchmentNotice icon={<ShieldCheck size={15} />}>
          You will be asked to sign in before registering.
        </ParchmentNotice>
      ) : null}

      <FeeLedger total={false} />
      {/* Always here, so the link at the top of the page has a target. */}
      <div id="group-offer" className={ds.offerAnchor}>{!confirmed && !status.blocked && <GroupOffer />}</div>

      <nav className={ds.passageGrid} aria-label="Delegate registration options">
        <PassageCard
          href="/delegate-registration"
          disabled={unknown || inRoom}
          Icon={UserPlus}
          title="Individual pass"
          text={inRoom ? "Not needed: you are already in a group." : "Register yourself and pay for a single delegate pass."}
        />
        <PassageCard
          href="/delegate-group-registration"
          disabled={unknown || (confirmed && !inRoom)}
          Icon={Users}
          title={inRoom ? "Your group" : "Group pass"}
          text={inRoom ? "Open your group to see its members, invite link and payment." : "Create a room or join with an invite link. Every 5th pass is free."}
        />
      </nav>
      <p className={styles.privacyNote}>BIT Patna students receive their pass offline from the college.</p>
    </Parchment>
  );
}

export function DelegatePortal() {
  const { user } = useAuth();
  return (
    <DelegateChamber
      kicker="TECHNIKA ’27 · BIT PATNA · THE INTER-ACADEMY ALLIANCE"
      title="The Delegate"
      emphasis="Conclave"
      copy={<>Gather your fellowship. Raise your college banner.<br />A grand welcome at BIT Patna awaits you.<br /><a href="#group-offer" className={ds.offerLink}>Group offer: bring 5, pay for 4</a></>}
      volume="THE DELEGATE ENCLAVE"
      footnote="One realm. Many academies. Every visiting scholar is welcome at the conclave."
      after={
        <section className={`academy-section ${ds.academies}`}>
          <Reveal className="section-intro">
            <Eyebrow>The three academies</Eyebrow>
            <h2>
              Your college. Your colours.<br /><em>Your moment.</em>
            </h2>
            <p>Every visiting contingent brings its own kind of brilliance.</p>
          </Reveal>
          <div className="academy-grid">
            {ACADEMIES.map(({ name, title, text, Icon, color }, i) => (
              <Reveal key={name} delay={i * 0.1}>
                <article className={`academy-card accent-${color}`}>
                  <Icon size={32} strokeWidth={1.1} />
                  <span className="academy-label">The {name} spirit</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <div>
                    <span>Delegates welcome</span>
                    <ChevronRight size={16} />
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
      }
    >
      <div className={styles.welcomeStack}>
        <Letter folio="BY OWL POST · FOR VISITING SCHOLARS" page="I / XXVII">
          <p className={ds.letterLead}>An invitation to the conclave</p>
          <h2 className={ds.letterTitle}>
            Passage to<br /><em>the extraordinary.</em>
          </h2>
          <ul className={ds.perkList}>
            {PERKS.map(({ Icon, title, text, featured }) => (
              <li key={title} className={featured ? ds.perkFeatured : undefined}>
                <Icon size={17} aria-hidden="true" />
                <span>
                  <strong>{title}</strong>
                  {text}
                </span>
              </li>
            ))}
          </ul>
          <div className={styles.signoff}>
            <div>
              <span>With warm regards,</span>
              <strong>Technika ’27</strong>
              <small>The delegate office · BIT Patna</small>
            </div>
            <WaxSeal />
          </div>
          <Divider />
        </Letter>
      </div>
      {/* Keyed by account so status always matches the signed-in user. */}
      <PassageParchment key={user?.id || "guest"} />
    </DelegateChamber>
  );
}
