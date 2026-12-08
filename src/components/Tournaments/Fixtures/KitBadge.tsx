import { SkinFilled } from "@ant-design/icons";
import { Kit, KIT_DETAILS } from "../../../utils/weeklySchedule";

/** The bib colour a side wears in a match: a shirt in that colour, named on hover and for screen readers. */
export default function KitBadge({ kit }: { kit: Kit }) {
  const { label, color } = KIT_DETAILS[kit];
  return (
    <span
      role="img"
      aria-label={`${label} bibs`}
      title={`${label} bibs`}
      style={{ display: "inline-flex", alignItems: "center", flex: "none" }}
    >
      <SkinFilled style={{ color, fontSize: 16 }} />
    </span>
  );
}
