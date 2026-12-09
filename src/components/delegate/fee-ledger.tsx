import { Sparkles } from "lucide-react";
import { delegateConfig } from "@/lib/delegate/config";
import ds from "./delegate.module.css";

const inr = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** Delegate pass fee, with the discount for visitors already registered for an event. */
export function FeeLedger({ hasEvents, total = true }: { hasEvents: boolean; total?: boolean }) {
  const { original, standard, withEvents } = delegateConfig.fees;
  const payable = hasEvents ? withEvents : standard;
  return (
    <div className={ds.feeLedger}>
      <div className={ds.feeRow}>
        <span>Delegate pass</span>
        <span>
          <s>{inr(original)}</s>
          <b>{inr(payable)}</b>
        </span>
      </div>
      {total && (
        <div className={`${ds.feeRow} ${ds.feeTotal}`}>
          <span>Total payable</span>
          <b>{inr(payable)}</b>
        </div>
      )}
      <p className={ds.feeHint}>Incl. convenience fee &amp; GST</p>
      {hasEvents && (
        <span className={ds.discountTag}>
          <Sparkles size={11} /> Event-registrant discount applied
        </span>
      )}
    </div>
  );
}
