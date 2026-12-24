## What and why

<!-- What does this change, and why? Link the issue or HARD-xx item. -->

## Checklist

- [ ] The title follows [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), such as `fix(billing): …`
- [ ] `npm run verify` passes
- [ ] `npm run test:e2e` passes, if a user can see the change
- [ ] The [product delivery](https://github.com/easy-hms/musha/blob/main/docs/project/product-delivery.md) matrix is updated, if clinic behavior changed
- [ ] The docs are updated in this pull request, if the behavior they describe changed
- [ ] A changeset is included (`npm run changeset`), if clinics will notice the change
- [ ] Tests, screenshots, and examples use synthetic data only
