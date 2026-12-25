import { SpaceMark } from './SpaceMark'
import type { SpaceTagData } from '../board-model'
import { useMoly } from '../store'

export function SpaceTag({
  space,
  always = false
}: {
  space: SpaceTagData
  always?: boolean
}): React.JSX.Element | null {
  const count = useMoly((store) => store.state?.spaces.length ?? 0)
  if (!always && count < 2) return null
  return (
    <span className="inline-flex max-w-[120px] shrink-0 items-center gap-1.5 text-xs text-muted [&>.space-glyph]:size-3.5">
      <SpaceMark space={space} />
      <span className="truncate" title={space.name}>
        {space.name}
      </span>
    </span>
  )
}
