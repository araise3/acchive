import { cn } from "@/lib/utils";

// The VCT league marks, the same files vlravg uses: Liquipedia's copies of Riot's league icons
// (VCT 2023 Americas League, VCT 2027 EMEA League dark mode, VCT 2023 Pacific League, VCT China),
// trimmed and shrunk to 64px. Decorative: the region's name always sits next to it.
// Width and height per mark, so they look equally big: Pacific is a solid disc, the others are open
// shapes that need more room (China's star most of all). Even heights sit on whole pixels.
const LOGOS = {
  Americas: { src: "/images/regions/americas.png", w: 17, h: 18 },
  EMEA: { src: "/images/regions/emea.png", w: 18, h: 18 },
  Pacific: { src: "/images/regions/pacific.png", w: 16, h: 16 },
  China: { src: "/images/regions/china.png", w: 18, h: 20 },
};
const SLOT = 16; // as wide as the icon of "All regions", so the names line up; a wider mark sticks out evenly
const GAP = 8;
const CAPITALS = 10; // height of a capital letter in text-sm

// Sits on the text's baseline, centred on its capitals; see Flag.jsx for why.
function RegionLogo({ region }) {
  const logo = LOGOS[region];
  if (!logo) return null;
  const { src, w, h } = logo;
  const side = (SLOT - w) / 2;
  return (
    <img
      src={src}
      alt=""
      width={w}
      height={h}
      decoding="async"
      className="inline-block max-w-none align-baseline"
      style={{ width: w, height: h, margin: `${(CAPITALS - h) / 2}px ${side + GAP}px ${(CAPITALS - h) / 2}px ${side}px` }}
    />
  );
}

// A region's name with its mark in front, for table cells, menus and cards.
export function RegionLabel({ region, className }) {
  return (
    <span className={cn("block whitespace-nowrap", className)}>
      <RegionLogo region={region} />
      {region}
    </span>
  );
}
