import { holds, type IsolationTarget } from '../../shared/isolation'
import { isNetworkPath } from '../../shared/path-rules'
import { realPathOf } from '../path-check'
import { platform } from '../platform'

// Looking up a network path makes Windows sign in to its host, so it is judged by its text alone.
async function openedPath(path: string): Promise<string> {
  return isNetworkPath(path, platform) ? path : ((await realPathOf(path)) ?? path)
}

/** Whether a file an agent asks for is a refused one under another name, such as a link or a Windows short name. */
export async function leadToRefused(paths: string[], refused: IsolationTarget[]): Promise<boolean> {
  const [files, targets] = await Promise.all([
    Promise.all(paths.map(openedPath)),
    Promise.all(
      refused.map(async (target) =>
        target.kind === 'command' ? target : { ...target, path: await openedPath(target.path) }
      )
    )
  ])
  return files.some((path) => targets.some((target) => holds(target, path, platform)))
}
