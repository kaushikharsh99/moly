# Changelog

## 0.1.6 · 2026-12-26

### New

- **Compare agents: give two or three agents the same work, see what each one changed and how its checks and tests went, and keep one result.**

### Improved

- **The limits button at the bottom of the sidebar shows which agent its usage belongs to.**
- Before Moly deletes a worktree, project or space, it looks again at what would be lost, and asks once more if that has changed.
- The model menu says when the chosen Claude model has no Fast mode.
- The orchestrator’s row in the sidebar shows that its conversation is opening, and the conversation opens while other work is in the queue.
- The orchestrator goes on with other tasks while the packages of a new task are installed.
- Retry on an account’s limits shows that it is working.

### Fixed

- **An automatic merge into your local folder no longer overwrites files that git ignores.**
- **“Always ask me before” also notices changes to databases, payments, logins and keys in files whose names have spaces, quotes or letters outside English.**
- On Windows, skills can be added from a folder and from a ZIP file.
- On Windows, Moly recognizes the worktree of a task when it cleans it up.
- Accepting a task works as soon as it shows as ready.

## 0.1.5 · 2026-12-25

### New

- **A new look for the whole app: rounder buttons and cards, new light and dark colors, and a sidebar tinted with the color of the space.**
- **A ring at the bottom of the sidebar shows the usage of the busiest account your agents work on.**
- **Connect a GitHub account that gh on this computer is already signed in to, without the browser.**
- Drag the edge of the sidebar to make it wider or narrower; a double-click brings back the usual width.

### Improved

- The board and chats, Skills and Settings are side by side at the bottom of the sidebar.
- Point at a space’s name to see a pencil that edits the space; a right-click on its icon opens its menu.
- Each service on the Accounts page has its own card, and removing a GitHub account says that gh in your terminal stays signed in.
- The arrow keys, Home and End move through every menu.
- Lists and dates are written in the language you chose for Moly.
- A calmer app icon.

### Fixed

- **Signing in to GitHub works with the current version of gh.**
- **On Windows, Moly no longer turns down an agent’s request for an ordinary file of your project.**
- On Windows, “Ask to commit” reaches the session that last edited each file.
- The permission card shows what a command does when it is split over several lines.
- Moly no longer freezes while an agent asks to write a long file with one command.
- Moly no longer blocks a git command you run in the project folder at the same moment.
- Strict mode works when a shared tool folder has links that loop.

## 0.1.4 · 2026-12-24

### Improved

- **The self-check runs on accounts that work and shows a separate result for each agent, and the update card names what did not pass.**
- The update and star cards sit in the corner and no longer cover the chat’s scrollbar.
- All six effort levels fit in the model picker, and the Smart compact menu stays above the preview.
- Clearer English texts, and Ukrainian texts that use the same terms everywhere.

### Fixed

- **Adding a Claude account works with both addresses of Claude’s sign-in page.**
- **Libraries with known security problems are updated.**
- A link to a page inside a GitHub repository is no longer taken for the repository itself.

## 0.1.3 · 2026-12-23

### New

- **Moly updates itself: it looks for a new release every hour, downloads it and installs it when you restart or quit.**
- **One card at the bottom right offers Moly, Claude Code and Codex updates, each with a Later button, and shows what’s new in Moly.**
- **Update Claude Code or Codex while agents work: their sessions restart on the new version and continue.**
- A new app icon.
- After you connect a GitHub account, Moly asks for a GitHub star, and asks again every few days until one is given.

### Improved

- Long text in choice menus wraps onto the next line instead of scrolling sideways.

### Fixed

- A Claude Code or Codex update that Moly found is no longer forgotten when Moly restarts.
- A pin on the preview takes its picture only after the page has finished drawing.
- Creating a git repository works inside a session.

## 0.1.2 · 2026-12-23

### New

- **Moly is ready to install: a signed and notarized download for Mac, and a signed installer for Windows.**

## 0.1.1 · 2026-12-22

### New

- **Moly Lab is now called Moly, and it keeps using your existing data and saved keys.**
- **When a check is stuck, run it again, skip the step or close the item; a skip can be undone and a closed item reopened.**
- Rename a project in its settings; its folder keeps its name.

### Improved

- Each check shows whether it is waiting, sent no report or its session lost contact.
- When a session loses its work-flow tools, Restore brings them back.
- A local file link opens in Safari or Microsoft Edge when the default app for web links is not a browser.

### Fixed

- A reply you are writing on the Board stays while its session still asks the same question.
- Work already being checked is still checked to the end when you turn checks off.
- A pin on the preview takes its picture again when the preview was resized meanwhile.
- On a Mac, processes an agent leaves running in the background end with its session.

## 0.1.0 · 2026-12-18

- First public release.
- Spaces: projects grouped with their own accounts, tools and settings.
- Every task runs in its own git worktree, with Claude Code, Codex and Grok side by side.
- One board shows every session: working, waiting for you or done, and the files each one changed.
- Several Claude and ChatGPT accounts per agent, with usage shown and an optional switch when one reaches its limit.
- An orchestrator that plans goals into tasks, hands them to agents, runs review checks and merges the result.
- Skill flows: review steps a task passes before it is done.
- A skills library with packs, presets, usage and a git backup.
- Linear, Jira and GitHub: tickets, issues and pull requests next to the work.
- A live preview of your web app with a picker that sends what you point at to the agent.
- Image, video and audio generation through Higgsfield.
- English, Spanish, French, Ukrainian and Russian.
- macOS on Apple silicon; a Windows installer built from source.
