import { splitToChars } from "@/utils/textUtils";

// Landing Title Variants
export const LandingTitleVariants = () => ({
  full: (
    <>
      <span className="text-purple-400">import</span>
      <span className="text-[#D4D4D4]">{" { myPortfolio }"}</span>
    </>
  ),
  break: (
    <>
      <span className="text-purple-400">import</span>
      <span className="text-[#D4D4D4]">
        {" {"}
        <br />
        myPort-
        <br />
        folio
        <br />
        {" }"}
      </span>
    </>
  ),
  vertical: (
    <>
      <span className="text-purple-400 landing-title-vertical-import">
        {splitToChars("import", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vertical-brace">
        {splitToChars(" {", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vertical-portfolio">
        {splitToChars(" myPortfolio ", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vertical-brace">
        {splitToChars(" }", "landing-char")}
      </span>
    </>
  ),
  vvertical: (
    <>
      <span className="text-purple-400 landing-title-vvertical-import">
        {splitToChars("import", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vvertical-brace">
        {splitToChars(" {", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vvertical-portfolio">
        {splitToChars(" myPortfolio ", "landing-char")}
      </span>
      <span className="text-[#D4D4D4] landing-title-vvertical-brace">
        {splitToChars(" }", "landing-char")}
      </span>
    </>
  ),
});

// Landing Subtitle Variants
export const LandingSubtitleVariants = () => ({
  full: "I stand on my own feet",
  "break-100-140": (
    <>
      I stand on
      <br />
      my own
      <br />
      feet
    </>
  ),
  "break-90-99": (
    <>
      I
      <br />
      stand
      <br />
      on
      <br />
      my
      <br />
      own
      <br />
      feet
    </>
  ),
  vertical: (
    <span className="landing-subtitle-vertical-text">
      {splitToChars("I stand on my own feet", "landing-char")}
    </span>
  ),
});

