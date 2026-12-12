---
name: euclid-sketchpad
description: Project skills for Euclid Sketchpad. Supports 4 actions — "deploy app" (version release: from a branch, opens the PR, merges it once CI passes and pushes the tag), "export diagram" (headless PNG/SVG/PDF), "merge pr" (merge release PR and push tag), "update screenshot" (copy app screenshot to GitHub Pages). Use when user says "deploy", "release", "cut a release", "export diagram", "merge release", "merge release pr", "update screenshot", or invokes /euclid-sketchpad.
allowed-tools: Bash(git tag *) Bash(git add *) Bash(git commit *) Bash(git push *) Bash(gh pr *) Bash(gh run *) Bash(./gradlew *) Bash(ls *) Bash(git checkout *) Bash(git pull *) Bash(git branch *) Bash(git diff *) Bash(git log *) Bash(git status *) Bash(cp *)
---

# Euclid Sketchpad

## Routing

Parse the user's input after the skill name to determine which action to run:

| Keywords | Action |
|----------|--------|
| "deploy", "release" | [Deploy App](#deploy-app) |
| "export" | [Export Diagram](#export-diagram) |
| "merge" | [Merge Release PR](#merge-release-pr) |
| "update screenshot", "screenshot" | [Update Screenshot](#update-screenshot) |

If the action is ambiguous or not provided, ask the user which action they want.

Pass any remaining text after the action keywords as input to that action (e.g. `/euclid-sketchpad deploy app as version 1.2.3` passes version `1.2.3` to Deploy App).

## Shared Principles

These apply to **Deploy App**:

- **No absolute paths.** Every path written to tracked files must be relative to the project root. Never write absolute filesystem paths (e.g. `/Users/...` or `/home/...`).
- **Minimal, accurate updates.** Only change what is needed. Don't rewrite sections that are already correct.
- **Run tests before committing.** Run `./gradlew clean test`. If any test fails, **stop** and report the failures. Do not commit or tag.

---

## Deploy App

Prepare a versioned release: bump version, update docs, tag, and commit.

### Inputs

Requires a **version number** (e.g. `1.0.1`, `1.1.0`, `2.0.0`).

- If the user did not provide a version number, **ask for one before proceeding**.
- Format: `<major>.<minor>.<patch>`, no `v` prefix in code (git tag uses `v` prefix).

### Version validation

1. Read the current version from `APP_VERSION` in `src/main/kotlin/euclidsketchpad/Main.kt`.
2. Compare the requested version to the current version using semver ordering:
   - **Requested < current**: warn the user that this is a downgrade and ask for confirmation.
   - **Requested == current**: check if git tag `v<version>` already exists (`git tag -l "v<version>"`). If it does, **stop** — the version is already released. If the tag does not exist, skip the `APP_VERSION` bump. If `docs/CHANGELOG.md` has an `## [Unreleased]` section, rename its heading to `## [<version>] - <today's date YYYY-MM-DD>`; otherwise add the entry as in step 2. Then continue from step 3.
   - **Requested > current**: proceed with the full flow below.

### Release flow (version > current)

#### 1. Bump APP_VERSION

Edit `src/main/kotlin/euclidsketchpad/Main.kt` — change the `APP_VERSION` constant to the new version string.

#### 2. Update CHANGELOG.md

- Read `docs/CHANGELOG.md`.
- Add a new `## [<version>] - <today's date YYYY-MM-DD>` section **above** the previous version entry.
- Populate from `git log` (last tag to HEAD) and `git diff`/`git status` (uncommitted changes).
- Group under `### Added`, `### Changed`, `### Fixed`, or `### Removed` (omit empty subsections).
- Do NOT alter existing version entries.

#### 3. Review spec and handoff

- Read `docs/SPEC.md` and `docs/HANDOFF.md`.
- Check whether recent changes have caused either to become stale:
  - New features or behavior not yet documented.
  - Sections that describe behavior differently from the current implementation.
  - Outdated build state, test counts, or architecture notes.
- If updates are needed, make them. If everything is current, skip.

#### 4. Update screenshot

Copy the application screenshot to the GitHub Pages site:

```
cp assets/euclidSketchpad.png docs/images/screenshot.png
```

#### 5. Run tests

Run `./gradlew clean test`. If any test fails, **stop the release** and report failures.

#### 6. Git tag and commit

- Stage all changed files by name.
- Commit with message: `Release v<version>`

#### 7. Push and release

Check which branch you are on (`git branch --show-current`).

**If on `main`:**
- Create an annotated git tag: `git tag -a v<version> -m "Release v<version>"`
- Push the commit and tag: `git push --follow-tags`
- Explain that pushing the `v*` tag triggers the GitHub Actions release workflow (`.github/workflows/release.yml`), which builds macOS (.dmg) and Windows (.msi) installers and creates a GitHub Release with them attached.

**If on a feature/side branch:** run the whole release without stopping. Invoking Deploy App is the user's authorization to push, open the PR, merge it, and push the tag.
- Do **NOT** create the git tag on the branch. The release tag must point to a commit on `main` and be pushed from `main`.
- If the branch is not named `release/<version>` and has not been pushed, rename it: `git branch -m release/<version>`. (If it was already pushed under another name, keep that name.)
- Push the branch: `git push -u origin <branch-name>`
- Create a pull request: `gh pr create --base main --title "Release v<version>" --body "<brief description>"`
- Wait for CI: `gh pr checks <number> --watch --fail-fast`. If no checks are reported, wait ~15 s and retry once, since checks can take a moment to register. If any check fails, **stop**: report the failing check and its link, and leave the PR open.
- When all checks pass, continue directly with [Merge Release PR](#merge-release-pr) steps 2–5 for this PR. Skip the confirmations in steps 1 and 5: the PR number and branch are already known.

---

## Export Diagram

Headless export of a diagram file to 9 files (3 modes x 3 formats: PNG, SVG, PDF).

### Inputs

- **Diagram path** (required): path to a `.json` diagram file.
- **Output directory** (optional, default `exports/`): where to write the exported files.

If the user did not provide a diagram path, **ask for one before proceeding**.

### Steps

1. Verify the diagram file exists.
2. Run the headless export:
   ```
   ./gradlew run --args="--export <diagram-path> <output-dir>"
   ```
3. Verify output with `ls -la <output-dir>/`. Expect 9 non-zero-size files:
   - `<name>_canvas.png`, `<name>_canvas.svg`, `<name>_canvas.pdf`
   - `<name>_custom.png`, `<name>_custom.svg`, `<name>_custom.pdf`
   - `<name>_autofit.png`, `<name>_autofit.svg`, `<name>_autofit.pdf`
4. Report the results to the user.

---

## Merge Release PR

Merge a release PR, push the release tag from `main`, and clean up the release branch. This is the second half of the release workflow — it picks up after **Deploy App** has committed the version bump and opened a PR.

### Steps

#### 1. Find the release PR

Run `gh pr list --head "release/" --state open` to find open PRs from `release/*` branches.

- If **no release PR is found**, tell the user and stop.
- If **multiple release PRs are found**, list them and ask which one to merge.
- If **exactly one** is found, confirm it with the user (show PR number, title, branch name) before proceeding.

#### 2. Merge the PR

```
gh pr merge <number> --merge --admin
```

If the merge fails, report the error and stop.

#### 3. Switch to main and pull

```
git checkout main
git pull
```

#### 4. Create and push the release tag

Extract the version number from the PR title (expected format: `Release v<version>`). Then:

```
git tag -a v<version> -m "Release v<version>"
git push --follow-tags
```

Explain that pushing the `v*` tag triggers the GitHub Actions release workflow (`.github/workflows/release.yml`), which builds macOS (.dmg) and Windows (.msi) installers and creates a GitHub Release with them attached.

#### 5. Clean up the release branch

When run on its own, **ask the user for confirmation** before deleting, and show the branch name. When reached from Deploy App, delete without asking.

```
git branch -d release/<version>
git push origin --delete release/<version>
```

The repository deletes merged PR branches on GitHub automatically, so the remote delete usually reports `remote ref does not exist`. That is expected and not a failure.

If declined, skip this step.

#### 6. Confirm the release workflow started

Run `gh run list --workflow release.yml --limit 1` and report the run (it should show the `v<version>` tag) to the user.

---

## Update Screenshot

Copy the application screenshot from `assets/euclidSketchpad.png` to `docs/images/screenshot.png` for the GitHub Pages site.

### Steps

1. Verify `assets/euclidSketchpad.png` exists.
2. Copy:
   ```
   cp assets/euclidSketchpad.png docs/images/screenshot.png
   ```
3. Confirm the copy succeeded with `ls -la docs/images/screenshot.png`.
4. Tell the user the screenshot has been updated. Remind them to commit if they want to persist the change.
