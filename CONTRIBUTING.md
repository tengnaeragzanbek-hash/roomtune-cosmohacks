# Working together on RoomTune

Use GitHub in your browser. No terminal is required.

## Where to work

| Role | Branch | Assignment |
| --- | --- | --- |
| Lead | `main` | Review and merge pull requests. Once connected, Vercel automatically deploys production from `main`. |
| Teammate 2 | `validation` only | Work only in [validation/](validation/README.md). |
| Teammate 3 | `docs-ui` only | Work only in [src/components/docs/](src/components/docs/README.md) and [docs/](docs/README.md). |
| Teammate 4 | No Git needed | Share classroom measurements, permitted `.wav` recordings, material prices and screenshots privately in Discord or Drive. |

Only the lead merges to `main`. Never push or upload directly to `main`. Stay inside your assigned folders. Leave `package.json`, `src/engine/` and the root `README.md` to the lead. Keep private data out of this public repository. Put demo videos on YouTube or Devpost.

## Upload files and request review

1. Open the repository on github.com. On the **Code** tab, switch the branch dropdown from `main` to your assigned branch.
2. Navigate to your assigned folder. Double-check the branch and path above the file list.
3. Select **Add file → Upload files**. Drag in the files that belong directly in that folder.
4. Enter a short summary. Select **Commit changes** on your assigned branch.
5. Open **Pull requests → New pull request**. Set **base** to `main` and **compare** to your assigned branch.
6. Check that every changed file belongs to you. Select **Create pull request**, describe what changed and ask the lead to review. Leave merging to the lead.

For the Cosmo Hacks AI disclosure, keep a brief log in each pull request. For each file, record the tool used, what it wrote or assisted with and what you checked. Write “none” for files created without AI assistance.
