# Contributing to Stewardry

Thank you for helping. Please read this before opening an issue or a pull request.

## Issues

- Search the existing issues first.
- For a bug, say what you did, what you expected and what happened instead, with the browser or
  API request and any error message.
- Report a security problem privately through GitHub's "Report a vulnerability" on this repository,
  not in a public issue.

Stewardry is a fork of [Bigcapital](https://github.com/bigcapitalhq/bigcapital). Report problems
with Stewardry here, not upstream.

## Pull requests

1. Open or comment on an issue first, so we can agree the approach before you write the code.
2. Fork the repository and branch from `develop`.
3. Keep the change focused on one thing, with tests where the code has them.
4. Run the checks below and make sure they pass.
5. Write commit messages in the
   [conventional-commit](https://www.conventionalcommits.org/) style with a package scope, for
   example `fix(server): …` or `feat(webapp): …`.
6. Open the pull request against `develop`.

By contributing you agree that your contribution is licensed under the AGPLv3, as the rest of the
project is.

## Local setup

The [README](README.md#run-it-locally) has the full steps. In short: Node.js 18, pnpm 9, Docker for
MariaDB, Redis and Gotenberg, then `pnpm install`, `pnpm run build:shared`, `pnpm run build:server`,
`pnpm run system:migrate:latest`, `pnpm run server:start` and `pnpm run dev:webapp`.

## Checks

```bash
pnpm run typecheck
pnpm run format:check
pnpm run lint:check
cd packages/server && pnpm test
cd packages/webapp && pnpm test
```

## Code review

Review comments are about the code, not the person who wrote it. Expect questions and suggested
changes; they are how the project stays maintainable.
