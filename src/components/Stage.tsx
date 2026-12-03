import Image from "next/image";

export type Scene = "mode" | "role" | "destination" | "road";

/**
 * One 16:10 screen, scaled to fit the window. The mode, role and destination
 * scenes are the designer's mockups: the wordmark, the question and the
 * artwork are painted into the image, and children are laid on top of it. The
 * destination image is reworked from the mockup, with the header moved up and
 * the panel made taller to fit the report. The road scene is a clean crop of
 * the mode photo, so it draws the header itself. Styles and the unit system
 * are in globals.css.
 */
export function Stage(props: { scene: Scene; question: string; children?: React.ReactNode }) {
  return (
    <main className="stage-wrap" data-scene={props.scene}>
      <div className="stage">
        <Image src={`/design/${props.scene}.jpg`} alt="" fill sizes="100vw" preload className="object-cover" />
        {props.scene === "road" ? (
          <>
            <div className="wash" />
            <i className="tri" />
            <Image
              className="wordmark"
              src="/design/wordmark.png"
              alt="VPP Adoption Highway"
              width={1700}
              height={192}
              loading="eager"
            />
            <h1 className="q">{props.question}</h1>
          </>
        ) : (
          <h1 className="sr-only">{props.question}</h1>
        )}
        {props.scene === "destination" && <h2 className="report-title">Final Report</h2>}
        {props.children}
      </div>
    </main>
  );
}

/** The designer's highway sign. The number sits in the arrow at its base. */
export function Sign(props: { label: string; number?: number | null; className?: string }) {
  return (
    <span className={`sign ${props.className ?? ""}`}>
      {props.label}
      <svg viewBox="0 0 57 39" aria-hidden="true">
        <path d="M28.5 0 57 21H43v18H14V21H0Z" fill="#f1f1f1" />
        <text x="28.5" y="34" textAnchor="middle" fontWeight="600" fontSize="21" fill="#1d1d1e">
          {props.number}
        </text>
      </svg>
    </span>
  );
}

export function Check() {
  return (
    <span className="check" aria-hidden="true">
      ✓
    </span>
  );
}
