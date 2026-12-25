import {
  Briefcase,
  PawPrint,
  Rocket,
  FlaskConical,
  Leaf,
  Star,
  Heart,
  House,
  Code,
  BookOpen,
  Music,
  Camera,
  Globe,
  Zap,
  Coffee,
  Gamepad2,
  Palette,
  Shield,
  Cloud,
  Moon,
  Sun,
  Gem,
  Anchor,
  Flag,
  type LucideIcon
} from 'lucide-react'
import type { SpaceIcon, SpaceLookValue } from '../../../shared/space-look'
const glyphs: Record<SpaceIcon, LucideIcon> = {
  briefcase: Briefcase,
  paw: PawPrint,
  rocket: Rocket,
  flask: FlaskConical,
  leaf: Leaf,
  star: Star,
  heart: Heart,
  home: House,
  code: Code,
  book: BookOpen,
  music: Music,
  camera: Camera,
  globe: Globe,
  bolt: Zap,
  coffee: Coffee,
  game: Gamepad2,
  palette: Palette,
  shield: Shield,
  cloud: Cloud,
  moon: Moon,
  sun: Sun,
  diamond: Gem,
  anchor: Anchor,
  flag: Flag
}
export function SpaceMark({
  space,
  muted
}: {
  space: SpaceLookValue
  muted?: boolean
}): React.JSX.Element {
  const Icon = glyphs[space.icon]
  return (
    <span
      className="space-glyph inline-flex shrink-0 items-center justify-center"
      aria-hidden="true"
      data-space-icon={space.icon}
      style={{
        color: muted
          ? 'var(--muted)'
          : `color-mix(in srgb, var(--space-${space.color}) var(--space-glyph-${space.color}), var(--fg))`
      }}
    >
      {/* Inline styles must beat the global .lucide and selected rail/button rules. */}
      <Icon style={{ width: '100%', height: '100%', color: 'inherit', strokeWidth: 1.8 }} />
    </span>
  )
}
