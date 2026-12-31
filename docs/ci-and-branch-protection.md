# Continuous checks and branch protection

What runs on every pull request, and how the main branch is protected. Items marked done have run; the rest are still to do.

## Frontend

- [x] **Checks on pull requests**: `.github/workflows/ci.yml` runs `npm run lint`, `npm test` and `npm run build` (which type-checks), after installing `liblouis-bin` for the braille tests. Tests use placeholder Supabase settings (`vite.config.ts`), so they pass without a `.env`.
- [ ] **Secret scanning in CI**: a separate `secrets` job over the pull request's commits.
- [ ] **GitHub secret scanning and push protection**: a repository setting (Security).
- [ ] **Accessibility job (`a11y`)**: build, serve with `vite preview`, and run `e2e/a11y.mjs` with Chrome installed in CI. The script is written for the full local stack; against a bare preview it only covers pages that render without a backend. Start with `A11Y_FAIL_ON=serious` and tighten later. It does not replace the keyboard and screen reader pass.
- [ ] **Ruleset on `main`**: require `check`, `secrets` and `a11y`, leave the bypass list empty, and tick "up to date". Add each check only after it has run once on a pull request.
- [ ] **Say it in the README**: which checks are required.
