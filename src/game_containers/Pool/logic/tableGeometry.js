import { Vector } from './Vector'
import {
  TABLE_WIDTH as W,
  TABLE_HEIGHT as H,
  CUSHION_WIDTH as CW,
  CORNER_MOUTH as CM,
  CORNER_JAW_BACK as CJ,
  SIDE_MOUTH as SM,
  SIDE_JAW_BACK as SJ
} from '../constants'

// The six cushions, one between each pair of pockets. Each is a list of points:
// jaw back -> nose start -> nose end -> jaw back. The "nose" is the straight edge
// the balls hit, lying exactly on the felt's edge. The "jaws" are the short angled ends
// that lead into each pocket.
//
// The points go clockwise around the table (left to right along the top), so the felt
// is always on the same side of every edge. That lets each edge work out which way is
// "into the table" (its normal) without any special cases.
const MID = W / 2

export const CUSHIONS = [
  // top, left of the side pocket
  [[CJ, -CW], [CM, 0], [MID - SM, 0], [MID - SJ, -CW]],
  // top, right of the side pocket
  [[MID + SJ, -CW], [MID + SM, 0], [W - CM, 0], [W - CJ, -CW]],
  // right
  [[W + CW, CJ], [W, CM], [W, H - CM], [W + CW, H - CJ]],
  // bottom, right of the side pocket
  [[W - CJ, H + CW], [W - CM, H], [MID + SM, H], [MID + SJ, H + CW]],
  // bottom, left of the side pocket
  [[MID - SJ, H + CW], [MID - SM, H], [CM, H], [CJ, H + CW]],
  // left
  [[-CW, H - CJ], [0, H - CM], [0, CM], [-CW, CJ]]
]

// Every cushion edge as a line segment the physics can bounce balls off.
//   a, b   - the two ends
//   normal - unit vector pointing away from the cushion, toward where the balls are
export const CUSHION_SEGMENTS = CUSHIONS.flatMap(points =>
  points.slice(0, -1).map((point, i) => {
    const a = new Vector(...point)
    const b = new Vector(...points[i + 1])
    const along = b.subtract(a)
    // Rotating a clockwise-going edge a quarter turn this way points into the table
    const normal = new Vector(-along.y, along.x).normalize()
    return { a, b, normal }
  })
)

// True if a point is on the felt (inside the cushion noses). A ball's center can only get
// outside this area through a pocket's mouth, because the cushions block everywhere else.
export function isOnFelt (pos) {
  return pos.x >= 0 && pos.x <= W && pos.y >= 0 && pos.y <= H
}
