# Contributing to Easy HMS Local

Thank you for helping. Easy HMS Local runs real clinics, so every change needs tests and must never touch real patient data.

## Before you start

- **Bugs:** open an issue with the steps to reproduce, using synthetic data. Report security issues through the [security policy](SECURITY.md) instead.
- **Features:** open an issue first to discuss the change. Clinic behavior is defined by the rules in the [product delivery](docs/project/product-delivery.md) matrix, so a new feature usually starts as a new rule.

## Make a change

1. [Set up a development environment](docs/contributing/development.md).
2. Make your change, following the conventions in `apps/web/AGENTS.md` and the [frontend guide](docs/contributing/frontend.md).
3. Add or update tests, and update the product delivery matrix when clinic behavior changes. See [testing](docs/contributing/testing.md).
4. Run `npm run verify`. For changes a user can see, also run `npm run test:e2e`.
5. If clinics will notice the change, run `npm run changeset` and commit the file it generates. See [releases](docs/contributing/releases.md#publish-a-release).
6. Open a pull request that explains what changed and why.

## Ground rules

Everyone taking part in Easy HMS Local follows the [code of conduct](CODE_OF_CONDUCT.md).

- Use synthetic data everywhere: tests, screenshots, demos, and issue reports.
- Keep each pull request focused. Do not mix refactoring with behavior changes.
- Keep the docs accurate. Update a guide in the same pull request as the behavior it describes, and never document something that has not shipped. Every guide in `docs/` starts with a table of contents and an Introduction. `npm run docs:check` checks this, and every link.

## License

Easy HMS Local is licensed under the [GNU AGPL v3.0](LICENSE). By contributing, you agree that your contribution is licensed under it too.
