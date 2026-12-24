/* The road signs learners study and are quizzed on, drawn to the Indian standard (IRC:67).
   Each sign: { id, name, meaning, group, art }, where art is drawn in a 100 x 100 box. */
const RED = '#c8102e';
const BLUE = '#0b4ea2';
const BLACK = '#111';

const Prohibit = ({ children, slash = false }) => (
  <>
    <circle cx="50" cy="50" r="43" fill="#fff" stroke={RED} strokeWidth="9" />
    {children}
    {slash && <line x1="21" y1="21" x2="79" y2="79" stroke={RED} strokeWidth="8" />}
  </>
);
const Mandatory = ({ children }) => (
  <>
    <circle cx="50" cy="50" r="47" fill={BLUE} />
    {children}
  </>
);
const Warning = ({ children }) => (
  <>
    <path d="M50 9 L94 87 L6 87 Z" fill="#fff" stroke={RED} strokeWidth="8" strokeLinejoin="round" />
    {children}
  </>
);
const NoStop = ({ cross = false }) => (
  <>
    <circle cx="50" cy="50" r="43" fill={BLUE} stroke={RED} strokeWidth="9" />
    <line x1="21" y1="21" x2="79" y2="79" stroke={RED} strokeWidth="8" />
    {cross && <line x1="79" y1="21" x2="21" y2="79" stroke={RED} strokeWidth="8" />}
  </>
);
const Text = ({ children, size = 34, y = 50, fill = BLACK }) => (
  <text x="50" y={y} fill={fill} fontSize={size} fontWeight="700" fontFamily="Arial, sans-serif" textAnchor="middle" dominantBaseline="central">
    {children}
  </text>
);
/* A line with an arrowhead: `d` is the line, (x, y, angle) the head; angle 0 points up */
const Arrow = ({ d, x, y, angle = 0, color = BLACK }) => (
  <>
    <path d={d} fill="none" stroke={color} strokeWidth="8" />
    <path d="M0 -13 L12 5 L-12 5 Z" fill={color} transform={`translate(${x} ${y}) rotate(${angle})`} />
  </>
);
const Road = ({ d, width = 7 }) => <path d={d} fill="none" stroke={BLACK} strokeWidth={width} strokeLinecap="butt" />;

const LEFT = { d: 'M58 74 V46 H40', x: 34, y: 46, angle: -90 };
const RIGHT = { d: 'M42 74 V46 H60', x: 66, y: 46, angle: 90 };
const AHEAD = { d: 'M50 76 V38', x: 50, y: 33, angle: 0 };

export const GROUPS = {
  must: { title: 'You must or must not', hint: 'Mandatory signs. Breaking them is an offense.' },
  caution: { title: 'Be careful', hint: 'Triangles warn of what is ahead: slow down and look.' },
  info: { title: 'Good to know', hint: 'Blue rectangles give information.' },
};

export const SIGNS = [
  { id: 'stop', group: 'must', name: 'Stop', meaning: 'Come to a complete stop at the line, and go only when the way is clear.',
    art: <><path d="M31 4 H69 L96 31 V69 L69 96 H31 L4 69 V31 Z" fill={RED} /><Text size={27} fill="#fff">STOP</Text></> },
  { id: 'give-way', group: 'must', name: 'Give way', meaning: 'Slow down and let traffic on the other road go first.',
    art: <path d="M50 91 L94 13 L6 13 Z" fill="#fff" stroke={RED} strokeWidth="9" strokeLinejoin="round" /> },
  { id: 'no-entry', group: 'must', name: 'No entry', meaning: 'Vehicles may not enter this road from this side.',
    art: <><circle cx="50" cy="50" r="47" fill={RED} /><rect x="18" y="41" width="64" height="18" fill="#fff" /></> },
  { id: 'speed-50', group: 'must', name: 'Speed limit 50 km/h', meaning: 'Do not drive faster than 50 km/h.', art: <Prohibit><Text size={42}>50</Text></Prohibit> },
  { id: 'no-straight', group: 'must', name: 'Straight ahead prohibited', meaning: 'You may not continue straight on: turn instead.', art: <Prohibit slash><Arrow {...AHEAD} /></Prohibit> },
  { id: 'no-left', group: 'must', name: 'Left turn prohibited', meaning: 'You may not turn left here.', art: <Prohibit slash><Arrow {...LEFT} /></Prohibit> },
  { id: 'no-right', group: 'must', name: 'Right turn prohibited', meaning: 'You may not turn right here.', art: <Prohibit slash><Arrow {...RIGHT} /></Prohibit> },
  { id: 'no-u-turn', group: 'must', name: 'U-turn prohibited', meaning: 'You may not turn around to go back the way you came.',
    art: <Prohibit slash><Arrow d="M36 74 V44 A14 14 0 0 1 64 44 V58" x={64} y={63} angle={180} /></Prohibit> },
  { id: 'no-parking', group: 'must', name: 'No parking', meaning: 'You may stop briefly to pick up or drop off, but not park.', art: <NoStop /> },
  { id: 'no-stopping', group: 'must', name: 'No stopping or standing', meaning: 'You may not stop here at all, not even briefly.', art: <NoStop cross /> },
  { id: 'height-limit', group: 'must', name: 'Height limit', meaning: 'Vehicles taller than the height shown may not pass.',
    art: <Prohibit><path d="M50 31 L40 16 H60 Z M50 69 L40 84 H60 Z" fill={BLACK} /><Text size={25}>3.5m</Text></Prohibit> },
  { id: 'width-limit', group: 'must', name: 'Width limit', meaning: 'Vehicles wider than the width shown may not pass.',
    art: <Prohibit><path d="M29 50 L14 40 V60 Z M71 50 L86 40 V60 Z" fill={BLACK} /><Text size={26}>2m</Text></Prohibit> },
  { id: 'must-left', group: 'must', name: 'Compulsory turn left', meaning: 'You must turn left.', art: <Mandatory><Arrow {...LEFT} color="#fff" /></Mandatory> },
  { id: 'must-right', group: 'must', name: 'Compulsory turn right', meaning: 'You must turn right.', art: <Mandatory><Arrow {...RIGHT} color="#fff" /></Mandatory> },
  { id: 'must-ahead', group: 'must', name: 'Compulsory ahead', meaning: 'You must go straight on.', art: <Mandatory><Arrow {...AHEAD} color="#fff" /></Mandatory> },
  { id: 'keep-left', group: 'must', name: 'Compulsory keep left', meaning: 'Pass on the left side of the island or obstacle.',
    art: <Mandatory><Arrow d="M69 31 L39 61" x={35} y={65} angle={-135} color="#fff" /></Mandatory> },
  { id: 'left-curve', group: 'caution', name: 'Left-hand curve', meaning: 'The road bends to the left. Slow down before the bend.', art: <Warning><Arrow d="M56 78 V60 Q56 52 47 47" x={43} y={44} angle={-50} /></Warning> },
  { id: 'right-curve', group: 'caution', name: 'Right-hand curve', meaning: 'The road bends to the right. Slow down before the bend.', art: <Warning><Arrow d="M44 78 V60 Q44 52 53 47" x={57} y={44} angle={50} /></Warning> },
  { id: 'cross-road', group: 'caution', name: 'Crossroad', meaning: 'Another road crosses yours ahead. Watch both sides.', art: <Warning><Road d="M50 36 V79 M30 61 H70" width={8} /></Warning> },
  { id: 't-junction', group: 'caution', name: 'T-intersection', meaning: 'Your road ends at another road: you will have to turn left or right.', art: <Warning><Road d="M50 79 V48 M33 51 H67" width={8} /></Warning> },
  { id: 'y-junction', group: 'caution', name: 'Y-intersection', meaning: 'The road splits in two ahead.', art: <Warning><Road d="M50 79 V60 L36 45 M50 60 L64 45" width={8} /></Warning> },
  { id: 'side-left', group: 'caution', name: 'Side road left', meaning: 'A road joins from the left. Watch for vehicles coming out of it.', art: <Warning><Road d="M50 36 V79 M50 61 H30" width={8} /></Warning> },
  { id: 'side-right', group: 'caution', name: 'Side road right', meaning: 'A road joins from the right. Watch for vehicles coming out of it.', art: <Warning><Road d="M50 36 V79 M50 61 H70" width={8} /></Warning> },
  { id: 'narrow-road', group: 'caution', name: 'Narrow road ahead', meaning: 'The road gets narrower. Slow down and be ready to give way.', art: <Warning><Road d="M34 79 V66 L44 55 V40 M66 79 V66 L56 55 V40" width={6} /></Warning> },
  { id: 'signal', group: 'caution', name: 'Traffic signal ahead', meaning: 'Traffic lights ahead. Be ready to stop.',
    art: <Warning><rect x="41" y="36" width="18" height="44" rx="4" fill={BLACK} /><circle cx="50" cy="44" r="5" fill="#e53935" /><circle cx="50" cy="58" r="5" fill="#fbc02d" /><circle cx="50" cy="72" r="5" fill="#43a047" /></Warning> },
  { id: 'hump', group: 'caution', name: 'Hump or rough road', meaning: 'A speed breaker or uneven road ahead. Slow right down.', art: <Warning><path d="M24 76 H76 V71 H66 Q50 45 34 71 H24 Z" fill={BLACK} /></Warning> },
  { id: 'parking', group: 'info', name: 'Parking', meaning: 'You may park here.', art: <><rect x="8" y="8" width="84" height="84" rx="6" fill={BLUE} /><Text size={62} fill="#fff">P</Text></> },
];

/* `label` describes the picture to screen readers; the quiz passes one that doesn't give the answer away */
export const SignImage = ({ sign, size = 96, label = sign.name }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label}>
    {sign.art}
  </svg>
);
